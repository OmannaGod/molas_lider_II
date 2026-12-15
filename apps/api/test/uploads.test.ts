import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import multipartPlugin from "@fastify/multipart";
import { ATTACHMENT_MAX_BYTES } from "@molas/shared";
import { registerErrorHandling } from "../src/plugins/error-handler";
import type { Storage } from "../src/lib/storage";
import {
  contentDisposition,
  displayName,
  inlineAllowed,
  matchesSignature,
  receiveUploads,
  removeObjects,
  requireStorage,
  storageName,
  type Uploaded,
} from "../src/lib/uploads";
import { PDF, PNG, ZIP, multipart, pad, type FilePart } from "./multipart";

describe("nomes e tipos", () => {
  it("displayName: sem pasta, sem controle, até 255", () => {
    expect(displayName("C:\\fotos\\nota.pdf")).toBe("nota.pdf");
    expect(displayName("a/b/c.png")).toBe("c.png");
    expect(displayName("  x\u0000y.pdf ")).toBe("xy.pdf");
    expect(displayName("")).toBe("arquivo");
    expect(displayName(`${"a".repeat(300)}.pdf`)).toHaveLength(255);
  });

  it("storageName: ASCII seguro e extensão minúscula", () => {
    expect(storageName("Orçamento Março (1).PDF")).toBe("Orcamento-Marco-1.pdf");
    expect(storageName("###.png")).toBe("arquivo.png");
    expect(storageName("semext")).toBe("semext");
  });

  it("matchesSignature confere o início do arquivo", () => {
    expect(matchesSignature("pdf", PDF)).toBe(true);
    expect(matchesSignature("png", PDF)).toBe(false);
    expect(matchesSignature("xlsx", ZIP)).toBe(true);
  });

  it("contentDisposition com fallback ASCII e filename* UTF-8", () => {
    expect(contentDisposition("attachment", 'Nota "ç".pdf')).toBe(
      `attachment; filename="Nota _c_.pdf"; filename*=UTF-8''Nota%20%22%C3%A7%22.pdf`,
    );
  });

  it("inlineAllowed só para PDF/PNG/JPEG", () => {
    expect(inlineAllowed("a.pdf")).toBe(true);
    expect(inlineAllowed("a.xlsx")).toBe(false);
    expect(inlineAllowed("a.exe")).toBe(false);
  });

  it("requireStorage: sem storage = 503 STORAGE_UNAVAILABLE", () => {
    expect(() => requireStorage(null)).toThrow(expect.objectContaining({ statusCode: 503, code: "STORAGE_UNAVAILABLE" }));
  });
});

// ---------- receiveUploads (multipart real, storage em memória) ----------

function memoryStorage(): Storage & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    bucket: "mem",
    objects,
    async put(key, body) {
      objects.set(key, body);
    },
    async get() {
      return null;
    },
    async delete(key) {
      objects.delete(key);
    },
    async deleteMany(keys) {
      keys.forEach((k) => objects.delete(k));
      return [];
    },
    async ensureBucket() {},
  };
}

describe("receiveUploads", () => {
  let app: FastifyInstance;
  const storage = memoryStorage();
  let saved: Uploaded[] = [];
  let existing = 0;

  beforeAll(async () => {
    app = Fastify();
    registerErrorHandling(app);
    await app.register(multipartPlugin);
    app.post("/up", async (request, reply) => {
      const data = await receiveUploads(request, storage, {
        keyPrefix: "teste/1",
        current: existing,
        max: 3,
        what: "Cada item aceita",
        persist: async (files, limit) => {
          if (existing + files.length > 3) throw limit(existing);
          saved.push(...files);
        },
      });
      return reply.status(201).send({ data });
    });
    await app.ready();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    storage.objects.clear();
    saved = [];
    existing = 0;
  });

  const upload = (files: FilePart[]) => {
    const body = multipart(files);
    return app.inject({ method: "POST", url: "/up", headers: body.headers, payload: body.payload });
  };

  it("sobe vários arquivos com chave no prefixo e persiste tudo", async () => {
    const res = await upload([
      { name: "Nota Fiscal.pdf", content: PDF },
      { name: "foto.png", content: PNG },
    ]);
    expect(res.statusCode, res.body).toBe(201);
    const data = res.json().data as Uploaded[];
    expect(data.map((d) => [d.fileName, d.mimeType])).toEqual([
      ["Nota Fiscal.pdf", "application/pdf"],
      ["foto.png", "image/png"],
    ]);
    expect(data[0]!.storageKey).toMatch(/^teste\/1\/[a-z0-9]+-Nota-Fiscal\.pdf$/);
    expect(saved).toHaveLength(2);
    expect([...storage.objects.keys()].sort()).toEqual(data.map((d) => d.storageKey).sort());
  });

  it("extensão não aceita ou conteúdo trocado: 415 e desfaz o que já subiu", async () => {
    const ext = await upload([
      { name: "ok.pdf", content: PDF },
      { name: "virus.exe", content: PDF },
    ]);
    expect(ext.statusCode).toBe(415);
    expect(ext.json().error).toMatchObject({ code: "FILE_TYPE_NOT_ALLOWED", details: { fileName: "virus.exe" } });
    const fake = await upload([{ name: "falso.png", content: PDF }]);
    expect(fake.statusCode).toBe(415);
    expect(storage.objects.size).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it("acima de 10 MB: 413 FILE_TOO_LARGE", async () => {
    const res = await upload([{ name: "grande.pdf", content: pad("%PDF-1.7\n", ATTACHMENT_MAX_BYTES + 1) }]);
    expect(res.statusCode).toBe(413);
    expect(res.json().error).toMatchObject({ code: "FILE_TOO_LARGE", details: { maxBytes: ATTACHMENT_MAX_BYTES } });
    expect(storage.objects.size).toBe(0);
  });

  it("limite somando os existentes: 409 ATTACHMENT_LIMIT, lote não salvo", async () => {
    existing = 2;
    const res = await upload([
      { name: "a.pdf", content: PDF },
      { name: "b.pdf", content: PDF },
    ]);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({ code: "ATTACHMENT_LIMIT", details: { max: 3, current: 2 } });
    expect(res.json().error.message).toContain("Cada item aceita no máximo 3 anexos");
    expect(storage.objects.size).toBe(0);
    expect(saved).toHaveLength(0);
  });

  it("sem arquivo: 400; não multipart: 400/415", async () => {
    const empty = await upload([]);
    expect(empty.statusCode).toBe(400);
    expect(empty.json().error.code).toBe("VALIDATION_ERROR");
    const json = await app.inject({ method: "POST", url: "/up", payload: {} });
    expect([400, 415]).toContain(json.statusCode);
  });

  it("removeObjects: best effort, sem storage só loga", async () => {
    const warns: unknown[] = [];
    const log = { warn: (o: unknown) => warns.push(o), error: () => {} } as never;
    await removeObjects(null, log, ["x"]);
    expect(warns).toHaveLength(1);
    storage.objects.set("k", PDF);
    await removeObjects(storage, log, ["k"]);
    expect(storage.objects.has("k")).toBe(false);
  });
});
