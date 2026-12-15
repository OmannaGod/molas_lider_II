import type { FastifyBaseLogger, FastifyRequest } from "fastify";
import { createId } from "@paralleldrive/cuid2";
import {
  ATTACHMENT_MAX_BYTES,
  ATTACHMENT_MAX_PER_ITEM,
  ATTACHMENT_TYPES,
  ERROR_CODES,
  attachmentKindFromFileName,
  type AttachmentKind,
} from "@molas/shared";
import { AppError } from "./errors";
import type { Storage } from "./storage";

/**
 * Infra genérica de upload de anexos (multipart -> storage S3/RustFS).
 * Cada módulo usa receiveUploads com o próprio keyPrefix/limite e grava as linhas no banco em `persist`.
 */

const ALLOWED = "Tipos aceitos: PDF, PNG, JPEG, XLSX e XLSM.";
const MAX_MB = ATTACHMENT_MAX_BYTES / (1024 * 1024);

export function requireStorage(storage: Storage | null): Storage {
  if (!storage) {
    throw new AppError(503, ERROR_CODES.STORAGE_UNAVAILABLE, "Armazenamento de anexos não configurado no servidor. Fale com o administrador.");
  }
  return storage;
}

// ---------- nomes e tipos ----------

/** Nome exibido: só o nome (sem pasta), sem caracteres de controle, até 255. */
export function displayName(raw: string): string {
  const base = (raw.split(/[\\/]/).pop() ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return (base || "arquivo").slice(0, 255);
}

/** Nome seguro para a chave no storage: ASCII, [A-Za-z0-9._-], extensão minúscula. */
export function storageName(fileName: string): string {
  const ascii = fileName.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const dot = ascii.lastIndexOf(".");
  const stem = (dot > 0 ? ascii.slice(0, dot) : ascii)
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  const ext = dot > 0 ? ascii.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  return `${stem || "arquivo"}${ext ? `.${ext}` : ""}`;
}

const SIGNATURES: Record<AttachmentKind, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46, 0x2d], // %PDF-
  png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  jpeg: [0xff, 0xd8, 0xff],
  xlsx: [0x50, 0x4b, 0x03, 0x04], // zip (OOXML)
  xlsm: [0x50, 0x4b, 0x03, 0x04],
};

export const matchesSignature = (kind: AttachmentKind, buf: Buffer) => {
  const sig = SIGNATURES[kind];
  return buf.length >= sig.length && sig.every((b, i) => buf[i] === b);
};

const typeNotAllowed = (fileName: string, why: string) =>
  new AppError(415, ERROR_CODES.FILE_TYPE_NOT_ALLOWED, `Arquivo "${fileName}" não permitido: ${why} ${ALLOWED}`, { fileName });

/** Content-Disposition com fallback ASCII e filename* UTF-8 (RFC 6266/5987). */
export function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const ascii = fileName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

export interface Uploaded {
  id: string;
  storageKey: string;
  fileName: string;
  mimeType: string;
  size: number;
}

const limitError = (current: number, max = ATTACHMENT_MAX_PER_ITEM, what = "Cada registro aceita") =>
  new AppError(409, ERROR_CODES.ATTACHMENT_LIMIT, `${what} no máximo ${max} anexos (já tem ${current}).`, { max, current });

const tooLarge = (fileName: string) =>
  new AppError(413, ERROR_CODES.FILE_TOO_LARGE, `Arquivo "${fileName}" passa de ${MAX_MB} MB.`, {
    fileName,
    maxBytes: ATTACHMENT_MAX_BYTES,
  });

export interface ReceiveOptions {
  /** Prefixo da chave no storage, sem barra final (ex.: colaboradores/{id}). */
  keyPrefix: string;
  /** Quantos anexos já existem (para o limite). */
  current: number;
  max: number;
  /** Texto do erro de limite: "<what> no máximo N anexos". */
  what: string;
  /**
   * Campos de texto do multipart (enviados ANTES dos arquivos), entregues uma vez, antes de qualquer arquivo subir ao storage.
   * Pode validar e lançar (400): nada é gravado.
   */
  onFields?: (fields: Record<string, string>) => void | Promise<void>;
  /** Grava no banco (em transação, rechecando o limite). Lança limitError se estourar. */
  persist: (uploaded: Uploaded[], limit: (now: number) => AppError) => Promise<void>;
}

/**
 * Upload genérico (multipart, 1+ arquivos). Lê um arquivo por vez (até 10 MB em memória), valida extensão + assinatura e
 * envia ao storage. Tudo ou nada: se um falhar, apaga do storage o que já subiu e não grava nada no banco.
 */
export async function receiveUploads(request: FastifyRequest, storage: Storage, opts: ReceiveOptions): Promise<Uploaded[]> {
  if (!request.isMultipart()) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Envie os arquivos como multipart/form-data");
  }
  const { current, max, what } = opts;
  const limit = (now: number) => limitError(now, max, what);
  const uploaded: Uploaded[] = [];
  let fileName = "";

  try {
    const parts = request.files({ limits: { fileSize: ATTACHMENT_MAX_BYTES, files: max + 1, fields: 20 } });
    let fieldsSeen = false;
    for await (const part of parts) {
      if (!fieldsSeen) {
        fieldsSeen = true;
        if (opts.onFields) {
          try {
            await opts.onFields(textFields(part.fields));
          } catch (err) {
            part.file.resume();
            throw err;
          }
        }
      }
      fileName = displayName(part.filename);
      if (current + uploaded.length >= max) {
        part.file.resume();
        throw limit(current);
      }
      const kind = attachmentKindFromFileName(fileName);
      if (!kind) {
        part.file.resume();
        throw typeNotAllowed(fileName, "extensão não aceita.");
      }
      const buf = await part.toBuffer();
      if (buf.length === 0) throw typeNotAllowed(fileName, "arquivo vazio.");
      if (!matchesSignature(kind.kind, buf)) throw typeNotAllowed(fileName, "o conteúdo não corresponde à extensão.");

      const id = createId();
      const storageKey = `${opts.keyPrefix}/${id}-${storageName(fileName)}`;
      await storage.put(storageKey, buf, kind.mimeType);
      uploaded.push({ id, storageKey, fileName, mimeType: kind.mimeType, size: buf.length });
    }
    if (uploaded.length === 0) {
      throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Nenhum arquivo enviado", [{ path: "files", message: "Selecione ao menos um arquivo" }]);
    }
    await opts.persist(uploaded, limit);
  } catch (err) {
    if (uploaded.length > 0) {
      const failed = await storage.deleteMany(uploaded.map((u) => u.storageKey)).catch(() => uploaded.map((u) => u.storageKey));
      if (failed.length > 0) request.log.error({ keys: failed }, "anexos órfãos no storage (falha ao desfazer upload)");
    }
    throw mapMultipartError(err, fileName, limit(current));
  }
  return uploaded;
}

/** Só os campos de texto (o último valor, se repetido). */
function textFields(fields: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, raw] of Object.entries(fields)) {
    const last = Array.isArray(raw) ? raw[raw.length - 1] : raw;
    const v = last as { type?: string; value?: unknown } | undefined;
    if (v?.type === "field" && typeof v.value === "string") out[name] = v.value;
  }
  return out;
}

function mapMultipartError(err: unknown, fileName: string, limitErr: AppError): unknown {
  const code = (err as { code?: string })?.code;
  if (code === "FST_REQ_FILE_TOO_LARGE") return tooLarge(fileName);
  if (code === "FST_FILES_LIMIT") return limitErr;
  if (code === "FST_PARTS_LIMIT" || code === "FST_FIELDS_LIMIT") {
    return new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Requisição multipart com partes demais");
  }
  return err;
}

/** Download inline só para tipos seguros de exibir no navegador (PDF/PNG/JPEG). */
export function inlineAllowed(fileName: string): boolean {
  const kind = attachmentKindFromFileName(fileName)?.kind;
  return kind ? ATTACHMENT_TYPES[kind].inline : false;
}

/** Best effort: falha só gera log (o registro no banco já foi apagado). */
export async function removeObjects(storage: Storage | null, log: FastifyBaseLogger, keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  if (!storage) {
    log.warn({ keys }, "storage não configurado: objetos de anexos não apagados");
    return;
  }
  const failed = await storage.deleteMany(keys).catch(() => keys);
  if (failed.length > 0) log.error({ keys: failed }, "falha ao apagar anexos do storage");
}
