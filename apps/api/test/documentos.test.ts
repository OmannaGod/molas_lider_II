import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS, todaySP } from "@molas/shared";
import { buildApp } from "../src/app";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, resetDb, testEnv, testPrisma as prisma } from "./helpers";
import { PDF, PNG, ZIP, memoryStorage, multipart } from "./multipart";

let app: FastifyInstance;
let admin: string;
let storage: ReturnType<typeof memoryStorage>;
let colabId: string;
let clienteId: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  storage = memoryStorage();
  app = await buildApp({ env: testEnv(), prisma, storage });
  await app.ready();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
  colabId = (await prisma.colaborador.create({ data: { nomeCompleto: "Ana" } })).id;
  clienteId = (await prisma.cliente.create({ data: { nome: "Cli", razaoSocial: "Cli LTDA" } })).id;
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

async function tipo(escopo: "colaboradores" | "clientes", nome: string, cookie = admin) {
  const r = await call(app, "POST", `/api/${escopo}/doc-tipos`, cookie, { nome });
  expect(r.statusCode, r.body).toBe(201);
  return r.json().id as string;
}

function upload(path: string, fields: Record<string, string>, files: { name: string; content: Buffer }[], cookie = admin) {
  const mp = multipart(files, fields);
  return app.inject({ method: "POST", url: path, payload: mp.payload, headers: { ...mp.headers, cookie } });
}

describe("tipos de documento", () => {
  it("CRUD por escopo, nome único sem caixa, exclusão bloqueada com documento", async () => {
    const cnh = await tipo("colaboradores", "CNH");
    await tipo("colaboradores", "ASO");
    await tipo("clientes", "CNH"); // outro escopo: ok

    const dup = await call(app, "POST", "/api/colaboradores/doc-tipos", admin, { nome: "cnh" });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe("DOC_TIPO_EXISTS");

    const list = await call(app, "GET", "/api/colaboradores/doc-tipos", admin);
    expect(list.json().data.map((t: { nome: string }) => t.nome)).toEqual(["ASO", "CNH"]);

    const ren = await call(app, "PATCH", `/api/colaboradores/doc-tipos/${cnh}`, admin, { nome: "CNH (habilitação)" });
    expect(ren.statusCode, ren.body).toBe(200);
    expect(ren.json()).toMatchObject({ nome: "CNH (habilitação)", documentosCount: 0 });

    await upload(`/api/colaboradores/${colabId}/documentos`, { tipoId: cnh }, [{ name: "cnh.pdf", content: PDF }]);
    const del = await call(app, "DELETE", `/api/colaboradores/doc-tipos/${cnh}`, admin);
    expect(del.statusCode).toBe(409);
    expect(del.json().error.code).toBe("DOC_TIPO_IN_USE");
    // tipo de cliente não aparece/serve no escopo de colaboradores
    const cliTipo = (await call(app, "GET", "/api/clientes/doc-tipos", admin)).json().data[0].id;
    expect((await call(app, "DELETE", `/api/colaboradores/doc-tipos/${cliTipo}`, admin)).statusCode).toBe(404);
    expect((await call(app, "DELETE", `/api/clientes/doc-tipos/${cliTipo}`, admin)).statusCode).toBe(204);
  });
});

describe("documentos de colaborador", () => {
  it("upload (1 documento por arquivo), lista com porTipo e filtros, download, PATCH e DELETE", async () => {
    const cnh = await tipo("colaboradores", "CNH");
    const aso = await tipo("colaboradores", "ASO");
    const base = `/api/colaboradores/${colabId}/documentos`;

    const up = await upload(base, { tipoId: cnh, data: "2025-03-10", observacao: "frente e verso" }, [
      { name: "frente.pdf", content: PDF },
      { name: "verso.png", content: PNG },
    ]);
    expect(up.statusCode, up.body).toBe(201);
    expect(up.json().data).toHaveLength(2);
    expect(up.json().data[0]).toMatchObject({
      tipo: { id: cnh, nome: "CNH" },
      data: "2025-03-10",
      observacao: "frente e verso",
      fileName: "frente.pdf",
      mimeType: "application/pdf",
      createdBy: { name: ADMIN.name },
    });
    const semData = await upload(base, { tipoId: aso }, [{ name: "aso.pdf", content: PDF }]);
    expect(semData.json().data[0].data).toBe(todaySP());
    expect(storage.objects.size).toBe(3);

    const list = await call(app, "GET", base, admin);
    expect(list.statusCode).toBe(200);
    expect(list.json().meta).toEqual({ page: 1, pageSize: 10, total: 3, totalPages: 1 });
    expect(list.json().data[0].tipo.nome).toBe("ASO"); // data desc
    expect(list.json().porTipo).toEqual([
      { tipoId: aso, nome: "ASO", count: 1 },
      { tipoId: cnh, nome: "CNH", count: 2 },
    ]);
    const y2025 = (await call(app, "GET", `${base}?ano=2025&mes=3&tipoId=${cnh}`, admin)).json();
    expect(y2025.meta.total).toBe(2);
    expect(y2025.porTipo).toEqual([{ tipoId: cnh, nome: "CNH", count: 2 }]);
    expect((await call(app, "GET", `${base}?ano=2025&mes=4`, admin)).json().meta.total).toBe(0);

    const docId = up.json().data[0].id;
    const dl = await call(app, "GET", `${base}/${docId}/download?inline=true`, admin);
    expect(dl.statusCode).toBe(200);
    expect(dl.headers["content-type"]).toBe("application/pdf");
    expect(dl.headers["content-disposition"]).toMatch(/^inline; filename="frente.pdf"/);
    expect(dl.rawPayload.equals(PDF)).toBe(true);

    const patch = await call(app, "PATCH", `${base}/${docId}`, admin, { tipoId: aso, observacao: "" });
    expect(patch.statusCode, patch.body).toBe(200);
    expect(patch.json()).toMatchObject({ tipo: { nome: "ASO" }, observacao: null, data: "2025-03-10" });

    expect((await call(app, "DELETE", `${base}/${docId}`, admin)).statusCode).toBe(204);
    expect(storage.objects.size).toBe(2);
    expect((await call(app, "GET", `${base}/${docId}/download`, admin)).statusCode).toBe(404);
  });

  it("validação: tipo de outro escopo, campos inválidos e arquivo proibido não deixam nada no storage", async () => {
    const cliTipo = await tipo("clientes", "Contrato");
    const base = `/api/colaboradores/${colabId}/documentos`;
    const r1 = await upload(base, { tipoId: cliTipo }, [{ name: "a.pdf", content: PDF }]);
    expect(r1.statusCode).toBe(400);
    expect(r1.json().error.details).toEqual([{ path: "tipoId", message: "Tipo de documento inválido" }]);
    const cnh = await tipo("colaboradores", "CNH");
    const r2 = await upload(base, { tipoId: cnh, data: "2025-02-30" }, [{ name: "a.pdf", content: PDF }]);
    expect(r2.statusCode).toBe(400);
    expect(r2.json().error.details).toContainEqual(expect.objectContaining({ path: "data" }));
    const r3 = await upload(base, { tipoId: cnh }, [{ name: "a.zip", content: ZIP }]);
    expect(r3.statusCode).toBe(415);
    expect(storage.objects.size).toBe(0);
    expect(await prisma.documento.count()).toBe(0);
    expect((await upload(`/api/colaboradores/nao-existe/documentos`, { tipoId: cnh }, [{ name: "a.pdf", content: PDF }])).statusCode).toBe(404);
  });

  it("documento de outro dono pela URL: 404", async () => {
    const cnh = await tipo("colaboradores", "CNH");
    const outro = (await prisma.colaborador.create({ data: { nomeCompleto: "Bia" } })).id;
    const up = await upload(`/api/colaboradores/${outro}/documentos`, { tipoId: cnh }, [{ name: "a.pdf", content: PDF }]);
    const docId = up.json().data[0].id;
    expect((await call(app, "GET", `/api/colaboradores/${colabId}/documentos/${docId}/download`, admin)).statusCode).toBe(404);
    expect((await call(app, "DELETE", `/api/colaboradores/${colabId}/documentos/${docId}`, admin)).statusCode).toBe(404);
    expect((await call(app, "DELETE", `/api/clientes/${outro}/documentos/${docId}`, admin)).statusCode).toBe(404);
  });

  it("permissões: ver lista/baixa; editar envia; excluir apaga", async () => {
    const cnh = await tipo("colaboradores", "CNH");
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.COLABORADORES_VER] });
    await createTestUser({ email: "ed@t.local", groupKey: "ED", permissions: [PERMISSIONS.COLABORADORES_EDITAR] });
    const ver = await loginAs(app, "ver@t.local");
    const ed = await loginAs(app, "ed@t.local");
    const base = `/api/colaboradores/${colabId}/documentos`;
    expect((await upload(base, { tipoId: cnh }, [{ name: "a.pdf", content: PDF }], ver)).statusCode).toBe(403);
    const up = await upload(base, { tipoId: cnh }, [{ name: "a.pdf", content: PDF }], ed);
    expect(up.statusCode).toBe(201);
    expect((await call(app, "GET", base, ver)).statusCode).toBe(200);
    expect((await call(app, "GET", "/api/colaboradores/doc-tipos", ver)).statusCode).toBe(200);
    expect((await call(app, "POST", "/api/colaboradores/doc-tipos", ver, { nome: "X" })).statusCode).toBe(403);
    expect((await call(app, "DELETE", `${base}/${up.json().data[0].id}`, ed)).statusCode).toBe(403);
    expect((await call(app, "GET", `/api/clientes/${clienteId}/documentos`, ver)).statusCode).toBe(403);
  });
});

describe("documentos de cliente", () => {
  it("mesma API no escopo de clientes; excluir o cliente apaga documentos e arquivos", async () => {
    const contrato = await tipo("clientes", "Contrato");
    const base = `/api/clientes/${clienteId}/documentos`;
    const up = await upload(base, { tipoId: contrato }, [{ name: "contrato.pdf", content: PDF }]);
    expect(up.statusCode, up.body).toBe(201);
    expect((await call(app, "GET", base, admin)).json().porTipo).toEqual([{ tipoId: contrato, nome: "Contrato", count: 1 }]);
    expect(storage.objects.size).toBe(1);

    expect((await call(app, "DELETE", `/api/clientes/${clienteId}`, admin)).statusCode).toBe(204);
    expect(await prisma.documento.count()).toBe(0);
    expect(storage.objects.size).toBe(0);
  });
});
