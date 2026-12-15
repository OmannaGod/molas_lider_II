import type { Readable } from "node:stream";
import type { FastifyBaseLogger, FastifyRequest } from "fastify";
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  osCodigo,
  ERROR_CODES,
  documentoFieldsSchema,
  type DocEscopo,
  type DocTipo,
  type Documento,
  type DocumentoFields,
  type DocumentoListResponse,
  type listDocumentosQuerySchema,
} from "@molas/shared";
import type { z } from "zod";
import { fromIsoDate, periodRange, toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { pageArgs, pageMeta } from "../../lib/pagination";
import type { Storage } from "../../lib/storage";
import { inlineAllowed, receiveUploads, removeObjects } from "../../lib/uploads";

type ListQuery = z.output<typeof listDocumentosQuerySchema>;

/** Arquivos por envio (cada arquivo vira um documento com os mesmos tipo/data/observação). */
export const DOCUMENTOS_MAX_POR_ENVIO = 10;

const OWNER: Record<DocEscopo, { label: string; field: "colaboradorId" | "clienteId"; prefix: string }> = {
  COLABORADOR: { label: "Colaborador", field: "colaboradorId", prefix: "documentos/colaboradores" },
  CLIENTE: { label: "Cliente", field: "clienteId", prefix: "documentos/clientes" },
};

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} não encontrado`);
const tipoInvalido = () =>
  new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", [{ path: "tipoId", message: "Tipo de documento inválido" }]);

const ownerWhere = (escopo: DocEscopo, ownerId: string): Prisma.DocumentoWhereInput => ({ escopo, [OWNER[escopo].field]: ownerId });

async function assertOwner(prisma: PrismaClient, escopo: DocEscopo, ownerId: string) {
  const exists =
    escopo === "COLABORADOR"
      ? await prisma.colaborador.findUnique({ where: { id: ownerId }, select: { id: true } })
      : await prisma.cliente.findUnique({ where: { id: ownerId }, select: { id: true } });
  if (!exists) throw notFound(OWNER[escopo].label);
}

async function assertTipo(prisma: PrismaClient, escopo: DocEscopo, tipoId: string) {
  const t = await prisma.docTipo.findFirst({ where: { id: tipoId, escopo }, select: { id: true } });
  if (!t) throw tipoInvalido();
}

/** Vínculo com OS: só documentos de cliente, e só OS do mesmo cliente. */
async function assertOs(prisma: PrismaClient, escopo: DocEscopo, ownerId: string, osNumero: number | null | undefined) {
  if (osNumero == null) return;
  if (escopo !== "CLIENTE") {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", [{ path: "osNumero", message: "Só documentos de cliente podem ser vinculados a uma OS" }]);
  }
  const os = await prisma.ordemServico.findFirst({ where: { numero: osNumero, clienteId: ownerId }, select: { numero: true } });
  if (!os) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", [{ path: "osNumero", message: "OS não encontrada para este cliente" }]);
  }
}

// ---------- tipos ----------

const tipoInclude = { _count: { select: { documentos: true } } } satisfies Prisma.DocTipoInclude;
const toDocTipo = (t: Prisma.DocTipoGetPayload<{ include: typeof tipoInclude }>): DocTipo => ({
  id: t.id,
  nome: t.nome,
  documentosCount: t._count.documentos,
});

async function assertNomeLivre(prisma: PrismaClient, escopo: DocEscopo, nome: string, exceptId?: string) {
  const other = await prisma.docTipo.findFirst({
    where: { escopo, nome: { equals: nome, mode: "insensitive" }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true },
  });
  if (other) throw tipoExists();
}
const tipoExists = () =>
  new AppError(409, ERROR_CODES.DOC_TIPO_EXISTS, "Já existe um tipo de documento com esse nome", [
    { path: "nome", message: "Já existe um tipo com esse nome" },
  ]);
const isUnique = (e: unknown) => (e as { code?: string })?.code === "P2002";

export async function listDocTipos(prisma: PrismaClient, escopo: DocEscopo): Promise<{ data: DocTipo[] }> {
  const rows = await prisma.docTipo.findMany({ where: { escopo }, include: tipoInclude, orderBy: [{ nome: "asc" }, { id: "asc" }] });
  return { data: rows.map(toDocTipo) };
}

export async function createDocTipo(prisma: PrismaClient, escopo: DocEscopo, nome: string): Promise<DocTipo> {
  await assertNomeLivre(prisma, escopo, nome);
  try {
    return toDocTipo(await prisma.docTipo.create({ data: { escopo, nome }, include: tipoInclude }));
  } catch (e) {
    throw isUnique(e) ? tipoExists() : e;
  }
}

export async function updateDocTipo(prisma: PrismaClient, escopo: DocEscopo, id: string, nome: string): Promise<DocTipo> {
  const t = await prisma.docTipo.findFirst({ where: { id, escopo }, select: { id: true } });
  if (!t) throw notFound("Tipo de documento");
  await assertNomeLivre(prisma, escopo, nome, id);
  try {
    return toDocTipo(await prisma.docTipo.update({ where: { id }, data: { nome }, include: tipoInclude }));
  } catch (e) {
    throw isUnique(e) ? tipoExists() : e;
  }
}

export async function deleteDocTipo(prisma: PrismaClient, escopo: DocEscopo, id: string): Promise<void> {
  const t = await prisma.docTipo.findFirst({ where: { id, escopo }, include: tipoInclude });
  if (!t) throw notFound("Tipo de documento");
  if (t._count.documentos > 0) {
    throw new AppError(409, ERROR_CODES.DOC_TIPO_IN_USE, `Tipo em uso por ${t._count.documentos} documento(s); não pode ser excluído`);
  }
  try {
    await prisma.docTipo.delete({ where: { id } });
  } catch (e) {
    // documento criado entre a contagem e a exclusão (FK RESTRICT)
    if ((e as { code?: string })?.code === "P2003") throw new AppError(409, ERROR_CODES.DOC_TIPO_IN_USE, "Tipo em uso; não pode ser excluído");
    throw e;
  }
}

// ---------- documentos ----------

const docInclude = {
  tipo: { select: { id: true, nome: true } },
  createdBy: { select: { id: true, name: true } },
  ordemServico: { select: { numero: true, data: true } },
} satisfies Prisma.DocumentoInclude;
type DocRow = Prisma.DocumentoGetPayload<{ include: typeof docInclude }>;

const toDocumento = (d: DocRow): Documento => ({
  id: d.id,
  tipo: d.tipo,
  data: toIsoDate(d.data),
  observacao: d.observacao,
  osNumero: d.osNumero,
  osCodigo: d.ordemServico ? osCodigo(d.ordemServico.numero, toIsoDate(d.ordemServico.data)) : null,
  fileName: d.fileName,
  mimeType: d.mimeType,
  size: d.size,
  createdAt: d.createdAt.toISOString(),
  createdBy: d.createdBy,
});

export async function listDocumentos(
  prisma: PrismaClient,
  escopo: DocEscopo,
  ownerId: string,
  q: ListQuery,
): Promise<DocumentoListResponse> {
  await assertOwner(prisma, escopo, ownerId);
  const range = periodRange(q.ano, q.mes);
  const periodo: Prisma.DocumentoWhereInput = { ...ownerWhere(escopo, ownerId), ...(range ? { data: range } : {}) };
  const filtroOs: Prisma.DocumentoWhereInput = q.osNumero !== undefined ? { osNumero: q.osNumero } : {};
  const where: Prisma.DocumentoWhereInput = { ...periodo, ...filtroOs, ...(q.tipoId ? { tipoId: q.tipoId } : {}) };
  const [total, rows, grupos] = await Promise.all([
    prisma.documento.count({ where }),
    prisma.documento.findMany({
      where,
      include: docInclude,
      orderBy: [{ data: "desc" }, { createdAt: "desc" }, { id: "asc" }],
      ...pageArgs(q),
    }),
    prisma.documento.groupBy({ by: ["tipoId"], where: { ...periodo, ...filtroOs }, _count: { _all: true } }),
  ]);
  const nomes = grupos.length
    ? await prisma.docTipo.findMany({ where: { id: { in: grupos.map((g) => g.tipoId) } }, select: { id: true, nome: true } })
    : [];
  const nomeDe = new Map(nomes.map((t) => [t.id, t.nome]));
  const porTipo = grupos
    .map((g) => ({ tipoId: g.tipoId, nome: nomeDe.get(g.tipoId) ?? "", count: g._count._all }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return { data: rows.map(toDocumento), meta: pageMeta(q.page, q.pageSize, total), porTipo };
}

/** Upload multipart: campos tipoId/data/observacao ANTES dos arquivos; 1 documento por arquivo. Tudo ou nada. */
export async function uploadDocumentos(
  request: FastifyRequest,
  prisma: PrismaClient,
  storage: Storage,
  escopo: DocEscopo,
  ownerId: string,
  userId: string,
): Promise<Documento[]> {
  await assertOwner(prisma, escopo, ownerId);
  let fields: DocumentoFields | undefined;
  const uploaded = await receiveUploads(request, storage, {
    keyPrefix: `${OWNER[escopo].prefix}/${ownerId}`,
    current: 0,
    max: DOCUMENTOS_MAX_POR_ENVIO,
    what: "Cada envio aceita",
    onFields: async (raw) => {
      fields = documentoFieldsSchema.parse(raw);
      await assertTipo(prisma, escopo, fields.tipoId);
      await assertOs(prisma, escopo, ownerId, fields.osNumero);
    },
    persist: async (files) => {
      const f = fields!;
      await prisma.documento.createMany({
        data: files.map((u) => ({
          id: u.id,
          escopo,
          [OWNER[escopo].field]: ownerId,
          tipoId: f.tipoId,
          data: fromIsoDate(f.data),
          observacao: f.observacao,
          osNumero: f.osNumero,
          fileName: u.fileName,
          storageKey: u.storageKey,
          mimeType: u.mimeType,
          size: u.size,
          createdById: userId,
        })),
      });
    },
  });
  const rows = await prisma.documento.findMany({ where: { id: { in: uploaded.map((u) => u.id) } }, include: docInclude });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return uploaded.map((u) => toDocumento(byId.get(u.id)!));
}

async function findDoc(prisma: PrismaClient, escopo: DocEscopo, ownerId: string, docId: string) {
  const doc = await prisma.documento.findFirst({ where: { id: docId, ...ownerWhere(escopo, ownerId) }, include: docInclude });
  if (!doc) throw notFound("Documento");
  return doc;
}

export async function updateDocumento(
  prisma: PrismaClient,
  escopo: DocEscopo,
  ownerId: string,
  docId: string,
  patch: { tipoId?: string; data?: string; observacao?: string | null; osNumero?: number | null },
): Promise<Documento> {
  await findDoc(prisma, escopo, ownerId, docId);
  if (patch.tipoId) await assertTipo(prisma, escopo, patch.tipoId);
  await assertOs(prisma, escopo, ownerId, patch.osNumero);
  const row = await prisma.documento.update({
    where: { id: docId },
    data: {
      ...(patch.tipoId ? { tipoId: patch.tipoId } : {}),
      ...(patch.data ? { data: fromIsoDate(patch.data) } : {}),
      ...(patch.observacao !== undefined ? { observacao: patch.observacao } : {}),
      ...(patch.osNumero !== undefined ? { osNumero: patch.osNumero } : {}),
    },
    include: docInclude,
  });
  return toDocumento(row);
}

export async function getDocumentoFile(
  prisma: PrismaClient,
  storage: Storage,
  escopo: DocEscopo,
  ownerId: string,
  docId: string,
): Promise<{ doc: DocRow; body: Readable; contentLength?: number; inlineAllowed: boolean }> {
  const doc = await findDoc(prisma, escopo, ownerId, docId);
  const obj = await storage.get(doc.storageKey);
  if (!obj) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Arquivo do documento não encontrado no armazenamento");
  return { doc, ...obj, inlineAllowed: inlineAllowed(doc.fileName) };
}

export async function deleteDocumento(
  prisma: PrismaClient,
  storage: Storage | null,
  log: FastifyBaseLogger,
  escopo: DocEscopo,
  ownerId: string,
  docId: string,
): Promise<void> {
  const doc = await findDoc(prisma, escopo, ownerId, docId);
  await prisma.documento.delete({ where: { id: doc.id } });
  await removeObjects(storage, log, [doc.storageKey]);
}

/** Chaves no storage dos documentos de um cliente (para apagar os arquivos depois de excluir o cliente). */
export async function clienteDocumentKeys(prisma: PrismaClient, clienteId: string): Promise<string[]> {
  const rows = await prisma.documento.findMany({ where: { clienteId }, select: { storageKey: true } });
  return rows.map((r) => r.storageKey);
}
