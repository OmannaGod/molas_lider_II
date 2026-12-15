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

const PJ = {
  nome: "Transportes Silva",
  razaoSocial: "Silva Transportes LTDA",
  documento: "11.222.333/0001-81",
  telefone: "(12) 99876-5432",
  cidade: "Jacareí",
  uf: "sp",
};

async function criar(body: Record<string, unknown> = PJ, cookie = admin) {
  const res = await call(app, "POST", "/api/clientes", cookie, body);
  expect(res.statusCode, res.body).toBe(201);
  return res.json();
}

describe("permissões", () => {
  it("401 sem sessão; ver só lê; criar não edita nem exclui", async () => {
    expect((await call(app, "GET", "/api/clientes")).statusCode).toBe(401);
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.CLIENTES_VER] });
    await createTestUser({ email: "criar@t.local", groupKey: "CRIAR", permissions: [PERMISSIONS.CLIENTES_CRIAR] });
    const ver = await loginAs(app, "ver@t.local");
    const criador = await loginAs(app, "criar@t.local");
    const c = await criar();

    expect((await call(app, "GET", "/api/clientes", ver)).statusCode).toBe(200);
    expect((await call(app, "GET", `/api/clientes/${c.id}`, ver)).statusCode).toBe(200);
    expect((await call(app, "POST", "/api/clientes", ver, PJ)).statusCode).toBe(403);

    expect((await call(app, "POST", "/api/clientes", criador, { ...PJ, documento: null })).statusCode).toBe(201);
    expect((await call(app, "GET", "/api/clientes", criador)).statusCode).toBe(403);
    expect((await call(app, "PATCH", `/api/clientes/${c.id}`, criador, { nome: "Y" })).statusCode).toBe(403);
    expect((await call(app, "DELETE", `/api/clientes/${c.id}`, criador)).statusCode).toBe(403);
  });
});

describe("CRUD", () => {
  it("cria normalizado, lê com veículos, atualiza e exclui (veículos juntos)", async () => {
    const c = await criar();
    expect(c).toMatchObject({
      nome: "Transportes Silva",
      tipo: "JURIDICA",
      documento: "11222333000181",
      telefone: "12998765432",
      uf: "SP",
      indicadorIe: 9,
      simplesNacional: false,
      veiculos: [],
    });
    await prisma.veiculo.create({ data: { clienteId: c.id, modelo: "SCANIA", placa: "ABC1234" } });

    const got = await call(app, "GET", `/api/clientes/${c.id}`, admin);
    expect(got.json().veiculos).toMatchObject([{ modelo: "SCANIA", placa: "ABC1234", clienteId: c.id }]);

    const upd = await call(app, "PATCH", `/api/clientes/${c.id}`, admin, { cidade: "São José dos Campos", regimeTributario: "SIMPLES" });
    expect(upd.statusCode, upd.body).toBe(200);
    expect(upd.json()).toMatchObject({ cidade: "São José dos Campos", regimeTributario: "SIMPLES", nome: "Transportes Silva" });

    expect((await call(app, "DELETE", `/api/clientes/${c.id}`, admin)).statusCode).toBe(204);
    expect((await call(app, "GET", `/api/clientes/${c.id}`, admin)).statusCode).toBe(404);
    expect(await prisma.veiculo.count()).toBe(0);
  });

  it("PATCH confere regras com os valores atuais", async () => {
    const c = await criar();
    // FISICA com CNPJ atual: documento inválido para o tipo
    const bad = await call(app, "PATCH", `/api/clientes/${c.id}`, admin, { tipo: "FISICA" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.details).toEqual([{ path: "documento", message: "CPF inválido" }]);
    // FISICA com CPF: razão social some
    const ok = await call(app, "PATCH", `/api/clientes/${c.id}`, admin, { tipo: "FISICA", documento: "529.982.247-25" });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(ok.json()).toMatchObject({ tipo: "FISICA", razaoSocial: null, documento: "52998224725" });
    // volta para JURIDICA sem razão social: 400
    const pj = await call(app, "PATCH", `/api/clientes/${c.id}`, admin, { tipo: "JURIDICA", documento: null });
    expect(pj.statusCode).toBe(400);
    expect(pj.json().error.details).toEqual([{ path: "razaoSocial", message: "Informe a razão social" }]);
  });

  it("validação e 404", async () => {
    const res = await call(app, "POST", "/api/clientes", admin, { nome: "X" });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("VALIDATION_ERROR");
    expect(res.json().error.details).toContainEqual(expect.objectContaining({ path: "razaoSocial" }));
    expect((await call(app, "GET", "/api/clientes/nao-existe", admin)).statusCode).toBe(404);
    expect((await call(app, "PATCH", "/api/clientes/nao-existe", admin, { nome: "Y" })).statusCode).toBe(404);
    expect((await call(app, "DELETE", "/api/clientes/nao-existe", admin)).statusCode).toBe(404);
  });
});

describe("listagem", () => {
  it("ordena por nome, pagina (15 padrão), busca em nome/razão/documento/placa e filtra tipo e cidade", async () => {
    const a = await criar({ ...PJ, nome: "Bravo Logística", razaoSocial: "Bravo LTDA", cidade: "Jacareí" });
    await criar({ nome: "ana souza", tipo: "FISICA", documento: "529.982.247-25", cidade: "Taubaté" });
    await criar({ nome: "Carlos Fretes", razaoSocial: "Fretes Zeta ME", documento: null, cidade: "JACAREÍ" });
    await prisma.veiculo.create({ data: { clienteId: a.id, modelo: "VOLVO FH", placa: "XYZ9A88" } });

    const all = await call(app, "GET", "/api/clientes", admin);
    expect(all.statusCode).toBe(200);
    expect(all.json().meta).toEqual({ page: 1, pageSize: 15, total: 3, totalPages: 1 });
    expect(all.json().data.map((c: { nome: string }) => c.nome)).toEqual(["ana souza", "Bravo Logística", "Carlos Fretes"]);
    expect(all.json().data.find((c: { id: string }) => c.id === a.id).veiculosCount).toBe(1);

    const names = async (qs: string) =>
      (await call(app, "GET", `/api/clientes?${qs}`, admin)).json().data.map((c: { nome: string }) => c.nome);
    expect(await names("search=zeta")).toEqual(["Carlos Fretes"]);
    expect(await names("search=11.222.333")).toEqual(["Bravo Logística"]);
    expect(await names("search=xyz-9a")).toEqual(["Bravo Logística"]);
    expect(await names("search=%25")).toEqual([]);
    expect(await names("tipo=FISICA")).toEqual(["ana souza"]);
    expect(await names("cidade=jacare")).toEqual(["Bravo Logística", "Carlos Fretes"]);
    expect((await call(app, "GET", "/api/clientes?pageSize=2&page=2", admin)).json()).toMatchObject({
      data: [{ nome: "Carlos Fretes" }],
      meta: { page: 2, pageSize: 2, total: 3, totalPages: 2 },
    });
  });
});
