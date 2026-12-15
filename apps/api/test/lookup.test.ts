import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS } from "@molas/shared";
import { buildApp } from "../src/app";
import { createLookupService } from "../src/modules/lookup/service";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, resetDb, testEnv, testPrisma as prisma } from "./helpers";

const CNPJ = "11222333000181";

/** fetch falso: rotas por prefixo de URL → [status, corpo]; conta chamadas. */
function fakeFetch(routes: Record<string, [number, unknown] | "throw">) {
  const calls: string[] = [];
  const fn = (async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    const r: [number, unknown] | "throw" = (key ? routes[key] : undefined) ?? [500, {}];
    if (r === "throw") throw new Error("timeout");
    const [status, body] = r;
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { fn, calls };
}

const brasilApiCnpj = {
  razao_social: "SILVA TRANSPORTES LTDA",
  nome_fantasia: "SILVA",
  ddd_telefone_1: "1239998888",
  email: "CONTATO@SILVA.COM.BR",
  cep: "12300-000",
  descricao_tipo_de_logradouro: "RUA",
  logradouro: "DAS FLORES",
  numero: "10",
  complemento: "",
  bairro: "CENTRO",
  municipio: "JACAREI",
  uf: "sp",
  codigo_municipio_ibge: 3524402,
  descricao_situacao_cadastral: "ATIVA",
};

describe("lookup service", () => {
  it("CNPJ: mapeia BrasilAPI (telefone e CEP só dígitos, IBGE) e usa cache", async () => {
    const f = fakeFetch({ "https://brasilapi.com.br/api/cnpj": [200, brasilApiCnpj] });
    const s = createLookupService({ fetch: f.fn });
    const r = await s.cnpj(CNPJ, "u1");
    expect(r).toEqual({
      cnpj: CNPJ,
      razaoSocial: "SILVA TRANSPORTES LTDA",
      nomeFantasia: "SILVA",
      telefone: "1239998888",
      email: "contato@silva.com.br",
      cep: "12300000",
      rua: "RUA DAS FLORES",
      numero: "10",
      complemento: null,
      bairro: "CENTRO",
      cidade: "JACAREI",
      uf: "SP",
      codigoMunicipioIbge: "3524402",
      situacaoCadastral: "ATIVA",
    });
    await s.cnpj(CNPJ, "u1");
    expect(f.calls).toHaveLength(1);
  });

  it("CNPJ: cai para a próxima fonte; 404 em todas → CNPJ_NOT_FOUND; falhas → CNPJ_LOOKUP_FAILED", async () => {
    const fallback = fakeFetch({ "https://brasilapi.com.br": "throw", "https://minhareceita.org": [200, brasilApiCnpj] });
    expect((await createLookupService({ fetch: fallback.fn }).cnpj(CNPJ, "u")).razaoSocial).toBe("SILVA TRANSPORTES LTDA");

    const nf = fakeFetch({ "https://": [404, {}] });
    await expect(createLookupService({ fetch: nf.fn }).cnpj(CNPJ, "u")).rejects.toMatchObject({ statusCode: 404, code: "CNPJ_NOT_FOUND" });
    const down = fakeFetch({ "https://": "throw" });
    await expect(createLookupService({ fetch: down.fn }).cnpj(CNPJ, "u")).rejects.toMatchObject({ statusCode: 502, code: "CNPJ_LOOKUP_FAILED" });
  });

  it("CEP: BrasilAPI, depois ViaCEP (com IBGE); erro do ViaCEP → CEP_NOT_FOUND", async () => {
    const b = fakeFetch({ "https://brasilapi.com.br/api/cep": [200, { street: "Rua A", neighborhood: "Centro", city: "Jacareí", state: "sp" }] });
    expect(await createLookupService({ fetch: b.fn }).cep("12300000", "u")).toEqual({
      cep: "12300000",
      rua: "Rua A",
      bairro: "Centro",
      cidade: "Jacareí",
      uf: "SP",
      codigoMunicipioIbge: null,
    });
    const v = fakeFetch({
      "https://brasilapi.com.br": [404, {}],
      "https://viacep.com.br": [200, { logradouro: "Rua B", bairro: "Vila", localidade: "Jacareí", uf: "SP", ibge: "3524402" }],
    });
    expect((await createLookupService({ fetch: v.fn }).cep("12300000", "u")).codigoMunicipioIbge).toBe("3524402");
    const nf = fakeFetch({ "https://brasilapi.com.br": [404, {}], "https://viacep.com.br": [200, { erro: "true" }] });
    await expect(createLookupService({ fetch: nf.fn }).cep("99999999", "u")).rejects.toMatchObject({ statusCode: 404, code: "CEP_NOT_FOUND" });
    const down = fakeFetch({ "https://": "throw" });
    await expect(createLookupService({ fetch: down.fn }).cep("12300000", "u")).rejects.toMatchObject({ statusCode: 502, code: "CEP_LOOKUP_FAILED" });
  });

  it("limite por usuário: 429 RATE_LIMITED com Retry-After", async () => {
    const f = fakeFetch({ "https://brasilapi.com.br/api/cep": [200, { city: "X" }] });
    const s = createLookupService({ fetch: f.fn, perUserPerMinute: 2 });
    await s.cep("12300000", "u");
    await s.cep("12300001", "u");
    await expect(s.cep("12300002", "u")).rejects.toMatchObject({ statusCode: 429, code: "RATE_LIMITED", headers: { "Retry-After": expect.any(String) } });
    await expect(s.cep("12300002", "outro")).resolves.toBeTruthy();
  });
});

describe("rotas de consulta", () => {
  let app: FastifyInstance;
  let admin: string;
  beforeEach(async () => {
    await resetDb();
    await seedDatabase(prisma, ADMIN);
    const f = fakeFetch({ "https://brasilapi.com.br/api/cnpj": [200, brasilApiCnpj], "https://brasilapi.com.br/api/cep": [200, { city: "Jacareí" }] });
    app = await buildApp({ env: testEnv(), prisma, lookupFetch: f.fn });
    await app.ready();
    admin = await loginAs(app, ADMIN.email, ADMIN.password);
  });
  afterEach(() => app.close());
  afterAll(() => prisma.$disconnect());

  it("CNPJ devolve existingClienteId; CNPJ/CEP inválidos 400; permissões criar/editar", async () => {
    const r = await call(app, "GET", `/api/lookup/cnpj/${CNPJ}`, admin);
    expect(r.statusCode, r.body).toBe(200);
    expect(r.json()).toMatchObject({ razaoSocial: "SILVA TRANSPORTES LTDA", existingClienteId: null, existingFornecedorId: null });
    const forn = await prisma.fornecedor.create({ data: { razaoSocial: "Silva", cnpj: CNPJ } });
    expect((await call(app, "GET", `/api/lookup/cnpj/${CNPJ}`, admin)).json().existingFornecedorId).toBe(forn.id);

    const c = await prisma.cliente.create({ data: { nome: "Silva", razaoSocial: "Silva", documento: CNPJ } });
    expect((await call(app, "GET", `/api/lookup/cnpj/${CNPJ}`, admin)).json().existingClienteId).toBe(c.id);

    expect((await call(app, "GET", "/api/lookup/cnpj/11222333000182", admin)).statusCode).toBe(400);
    expect((await call(app, "GET", "/api/lookup/cep/123", admin)).statusCode).toBe(400);
    expect((await call(app, "GET", "/api/lookup/cep/12300000", admin)).json()).toMatchObject({ cep: "12300000", cidade: "Jacareí" });

    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.CLIENTES_VER] });
    await createTestUser({ email: "ed@t.local", groupKey: "ED", permissions: [PERMISSIONS.CLIENTES_EDITAR] });
    expect((await call(app, "GET", "/api/lookup/cep/12300000", await loginAs(app, "ver@t.local"))).statusCode).toBe(403);
    expect((await call(app, "GET", "/api/lookup/cep/12300000", await loginAs(app, "ed@t.local"))).statusCode).toBe(200);
    await createTestUser({ email: "forn@t.local", groupKey: "FORN", permissions: [PERMISSIONS.FORNECEDORES_CRIAR] });
    expect((await call(app, "GET", `/api/lookup/cnpj/${CNPJ}`, await loginAs(app, "forn@t.local"))).statusCode).toBe(200);
    await createTestUser({ email: "colab@t.local", groupKey: "COLAB", permissions: [PERMISSIONS.COLABORADORES_EDITAR] });
    const colab = await loginAs(app, "colab@t.local");
    expect((await call(app, "GET", "/api/lookup/cep/12300000", colab)).statusCode).toBe(200);
    expect((await call(app, "GET", `/api/lookup/cnpj/${CNPJ}`, colab)).statusCode).toBe(403);
    await createTestUser({ email: "colabc@t.local", groupKey: "COLABC", permissions: [PERMISSIONS.COLABORADORES_CRIAR] });
    expect((await call(app, "GET", "/api/lookup/cep/12300000", await loginAs(app, "colabc@t.local"))).statusCode).toBe(200);
  });
});
