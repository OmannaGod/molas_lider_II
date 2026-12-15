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
  const res = await call(app, "POST", "/api/colaboradores", admin, body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

describe("colaboradores", () => {
  it("cria normalizado, lê, edita e inativa (sem exclusão)", async () => {
    const c = await criar({ nomeCompleto: "João da Silva", cpf: "529.982.247-25", celular: "(12) 99876-5432", dataNascimento: "1990-05-01" });
    expect(c).toMatchObject({ nomeCompleto: "João da Silva", cpf: "52998224725", celular: "12998765432", dataNascimento: "1990-05-01", ativo: true, rg: null });

    expect((await call(app, "GET", `/api/colaboradores/${c.id}`, admin)).json()).toMatchObject({ id: c.id });
    const upd = await call(app, "PATCH", `/api/colaboradores/${c.id}`, admin, { ativo: false, dataNascimento: null });
    expect(upd.statusCode, upd.body).toBe(200);
    expect(upd.json()).toMatchObject({ ativo: false, dataNascimento: null, nomeCompleto: "João da Silva" });

    expect((await call(app, "DELETE", `/api/colaboradores/${c.id}`, admin)).statusCode).toBe(404);
    expect((await call(app, "GET", "/api/colaboradores/nao-existe", admin)).statusCode).toBe(404);
    expect((await call(app, "PATCH", "/api/colaboradores/nao-existe", admin, { rg: "1" })).statusCode).toBe(404);
    const rg = await criar({ nomeCompleto: "Rita", rg: " 39.567.553-x " });
    expect(rg.rg).toBe("39567553X");
    const rgUpd = await call(app, "PATCH", `/api/colaboradores/${rg.id}`, admin, { rg: "12.345.678-9" });
    expect(rgUpd.json().rg).toBe("123456789");
    expect((await call(app, "PATCH", `/api/colaboradores/${rg.id}`, admin, { rg: " - . " })).json().rg).toBeNull();
    const bad = await call(app, "POST", "/api/colaboradores", admin, { nomeCompleto: "X", cpf: "11111111111" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.details).toContainEqual(expect.objectContaining({ path: "cpf" }));
  });

  it("lista: ordem por nome pt-BR, busca nome/cpf/celular/rg, filtro ativo, 15 por página", async () => {
    await criar({ nomeCompleto: "bruno lima", cpf: "52998224725" });
    await criar({ nomeCompleto: "Álvaro Souza", celular: "12988887777" });
    const inat = await criar({ nomeCompleto: "Carlos Melo" });
    await call(app, "PATCH", `/api/colaboradores/${inat.id}`, admin, { ativo: false });

    const all = await call(app, "GET", "/api/colaboradores", admin);
    expect(all.json().meta).toEqual({ page: 1, pageSize: 15, total: 3, totalPages: 1 });
    expect(all.json().data.map((c: { nomeCompleto: string }) => c.nomeCompleto)).toEqual(["Álvaro Souza", "bruno lima", "Carlos Melo"]);

    const names = async (qs: string) =>
      (await call(app, "GET", `/api/colaboradores?${qs}`, admin)).json().data.map((c: { nomeCompleto: string }) => c.nomeCompleto);
    expect(await names("search=529.982")).toEqual(["bruno lima"]);
    expect(await names("search=(12) 98888")).toEqual(["Álvaro Souza"]);
    expect(await names("search=melo")).toEqual(["Carlos Melo"]);
    expect(await names("ativo=true")).toEqual(["Álvaro Souza", "bruno lima"]);
    expect(await names("ativo=false")).toEqual(["Carlos Melo"]);

    const ativos = await call(app, "GET", "/api/colaboradores/ativos", admin);
    expect(ativos.statusCode).toBe(200);
    expect(ativos.json().data).toEqual([
      { id: expect.any(String), nomeCompleto: "Álvaro Souza" },
      { id: expect.any(String), nomeCompleto: "bruno lima" },
    ]);
    await criar({ nomeCompleto: "Dora RG", rg: "39567553X" });
    expect(await names("search=39.567.553")).toEqual(["Dora RG"]);
    expect(await names("search=39")).toEqual([]);
  });

  it("permissões: ver lê; criar não edita; /ativos também para quem mexe com OS", async () => {
    const c = await criar({ nomeCompleto: "Ana" });
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.COLABORADORES_VER] });
    await createTestUser({ email: "criar@t.local", groupKey: "CRIAR", permissions: [PERMISSIONS.COLABORADORES_CRIAR] });
    await createTestUser({ email: "os@t.local", groupKey: "OS", permissions: [PERMISSIONS.ORDENS_SERVICO_VER] });
    const ver = await loginAs(app, "ver@t.local");
    const criador = await loginAs(app, "criar@t.local");
    const os = await loginAs(app, "os@t.local");

    expect((await call(app, "GET", "/api/colaboradores", ver)).statusCode).toBe(200);
    expect((await call(app, "PATCH", `/api/colaboradores/${c.id}`, ver, { ativo: false })).statusCode).toBe(403);
    expect((await call(app, "POST", "/api/colaboradores", criador, { nomeCompleto: "B" })).statusCode).toBe(201);
    expect((await call(app, "PATCH", `/api/colaboradores/${c.id}`, criador, { ativo: false })).statusCode).toBe(403);
    expect((await call(app, "GET", "/api/colaboradores", os)).statusCode).toBe(403);
    expect((await call(app, "GET", "/api/colaboradores/ativos", os)).statusCode).toBe(200);
  });
});
