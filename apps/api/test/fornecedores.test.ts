import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;
let admin: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

async function criar(body: Record<string, unknown>) {
  const res = await call(app, "POST", "/api/fornecedores", admin, body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

describe("fornecedores", () => {
  it("CRUD com normalização; CNPJ único (409 CNPJ_IN_USE)", async () => {
    const f = await criar({ razaoSocial: "Aços Brasil LTDA", cnpj: "11.222.333/0001-81", telefone: "(12) 3333-4444", responsavel: "Zé" });
    expect(f).toMatchObject({ razaoSocial: "Aços Brasil LTDA", cnpj: "11222333000181", telefone: "1233334444", responsavel: "Zé", email: null });

    const dup = await call(app, "POST", "/api/fornecedores", admin, { razaoSocial: "Outro", cnpj: "11222333000181" });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error).toMatchObject({ code: "CNPJ_IN_USE", details: [{ path: "cnpj" }] });
    const other = await criar({ razaoSocial: "Sem CNPJ" });
    expect(await criar({ razaoSocial: "Também sem CNPJ" })).toMatchObject({ cnpj: null });
    expect((await call(app, "PATCH", `/api/fornecedores/${other.id}`, admin, { cnpj: "11222333000181" })).statusCode).toBe(409);
    expect((await call(app, "PATCH", `/api/fornecedores/${f.id}`, admin, { cnpj: "11222333000181", cidade: "Jacareí" })).json()).toMatchObject({
      cidade: "Jacareí",
    });

    expect((await call(app, "GET", `/api/fornecedores/${f.id}`, admin)).json()).toMatchObject({ id: f.id });
    expect((await call(app, "DELETE", `/api/fornecedores/${f.id}`, admin)).statusCode).toBe(204);
    expect((await call(app, "GET", `/api/fornecedores/${f.id}`, admin)).statusCode).toBe(404);
    expect((await call(app, "PATCH", `/api/fornecedores/${f.id}`, admin, { cidade: "X" })).statusCode).toBe(404);
    expect((await call(app, "DELETE", `/api/fornecedores/${f.id}`, admin)).statusCode).toBe(404);
  });

  it("lista: ordem razão social pt-BR, busca razão/fantasia/CNPJ, filtro cidade, 15 por página", async () => {
    await criar({ razaoSocial: "borrachas sul", cidade: "Taubaté" });
    await criar({ razaoSocial: "Ácos Norte", nomeFantasia: "Mola Forte", cnpj: "11222333000181", cidade: "Jacareí" });
    await criar({ razaoSocial: "Correias SA", cidade: "JACAREÍ" });
    const nomes = async (qs = "") =>
      (await call(app, "GET", `/api/fornecedores?${qs}`, admin)).json().data.map((f: { razaoSocial: string }) => f.razaoSocial);
    const all = await call(app, "GET", "/api/fornecedores", admin);
    expect(all.json().meta).toEqual({ page: 1, pageSize: 15, total: 3, totalPages: 1 });
    expect(await nomes()).toEqual(["Ácos Norte", "borrachas sul", "Correias SA"]);
    expect(await nomes("search=forte")).toEqual(["Ácos Norte"]);
    expect(await nomes("search=11.222")).toEqual(["Ácos Norte"]);
    expect(await nomes("search=_")).toEqual([]);
    expect(await nomes("cidade=jacare")).toEqual(["Ácos Norte", "Correias SA"]);
  });

  it("permissões fornecedores.*", async () => {
    const f = await criar({ razaoSocial: "X" });
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.FORNECEDORES_VER] });
    await createTestUser({ email: "ed@t.local", groupKey: "ED", permissions: [PERMISSIONS.FORNECEDORES_EDITAR] });
    const ver = await loginAs(app, "ver@t.local");
    const ed = await loginAs(app, "ed@t.local");
    expect((await call(app, "GET", "/api/fornecedores", ver)).statusCode).toBe(200);
    expect((await call(app, "POST", "/api/fornecedores", ver, { razaoSocial: "Y" })).statusCode).toBe(403);
    expect((await call(app, "PATCH", `/api/fornecedores/${f.id}`, ed, { razaoSocial: "Y" })).statusCode).toBe(200);
    expect((await call(app, "DELETE", `/api/fornecedores/${f.id}`, ed)).statusCode).toBe(403);
    expect((await call(app, "GET", "/api/fornecedores", ed)).statusCode).toBe(403);
  });
});
