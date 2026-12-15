import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS, todaySP } from "@molas/shared";
import { buildApp } from "../src/app";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, resetDb, testEnv, testPrisma as prisma } from "./helpers";
import { PDF, memoryStorage, multipart } from "./multipart";

let app: FastifyInstance;
let admin: string;
let clienteId: string;
let outroClienteId: string;
let veiculoId: string;
let ana: string;
let bia: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await buildApp({ env: testEnv(), prisma, storage: memoryStorage() });
  await app.ready();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
  clienteId = (await prisma.cliente.create({ data: { nome: "Transportes Silva", razaoSocial: "Silva LTDA", documento: "11222333000181" } })).id;
  outroClienteId = (await prisma.cliente.create({ data: { nome: "Outro", razaoSocial: "Outro LTDA" } })).id;
  veiculoId = (await prisma.veiculo.create({ data: { clienteId, modelo: "VOLVO FH", placa: "ABC1D23" } })).id;
  ana = (await prisma.colaborador.create({ data: { nomeCompleto: "Ana" } })).id;
  bia = (await prisma.colaborador.create({ data: { nomeCompleto: "Bia" } })).id;
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

async function criarOs(body: Record<string, unknown> = {}) {
  const r = await call(app, "POST", "/api/ordens-servico", admin, { clienteId, ...body });
  expect(r.statusCode, r.body).toBe(201);
  return r.json();
}
const os = (numero: number, path = "") => `/api/ordens-servico/${numero}${path}`;
async function ok(method: "POST" | "PATCH" | "PUT" | "DELETE", url: string, body?: unknown) {
  const r = await call(app, method, url, admin, body);
  expect(r.statusCode, r.body).toBe(method === "POST" && !url.endsWith("/converter") ? 201 : 200);
  return r.json();
}

describe("cabeçalho", () => {
  it("cria com veículo digitado e funcionários; veículo cadastrado zera o digitado; edita", async () => {
    const a = await criarOs({ placa: "xyz-9999", modelo: "scania", funcionarioIds: [bia, ana], nf: "123", vencimento: "2026-12-20" });
    expect(a).toMatchObject({
      numero: 1,
      tipo: "SERVICO",
      data: todaySP(),
      cliente: { id: clienteId, nome: "Transportes Silva", documento: "11222333000181" },
      veiculoId: null,
      placa: "XYZ9999",
      modelo: "SCANIA",
      nf: "123",
      nfs: null,
      vencimento: "2026-12-20",
      funcionarios: [
        { id: ana, nomeCompleto: "Ana" },
        { id: bia, nomeCompleto: "Bia" },
      ],
      totalServicos: 0,
      totalGeral: 0,
      desconto: 0,
      descontoTipo: null,
      servicos: [],
      pagamentos: [],
      pendencias: [],
    });
    const b = await criarOs({ tipo: "ORCAMENTO", veiculoId, placa: "XYZ9999", data: "2026-01-05" });
    expect(b).toMatchObject({ numero: 2, tipo: "ORCAMENTO", veiculoId, placa: "ABC1D23", modelo: "VOLVO FH", data: "2026-01-05" });

    const upd = await ok("PATCH", os(a.numero), { veiculoId, funcionarioIds: [ana], nf: "" });
    expect(upd).toMatchObject({ veiculoId, placa: "ABC1D23", modelo: "VOLVO FH", nf: null, funcionarios: [{ id: ana }] });
    expect((await prisma.ordemServico.findUnique({ where: { numero: a.numero } }))!.placa).toBeNull();
    const manual = await ok("PATCH", os(a.numero), { veiculoId: null, placa: "AAA1111", modelo: "x" });
    expect(manual).toMatchObject({ veiculoId: null, placa: "AAA1111", modelo: "X" });
  });

  it("validação: cliente, veículo de outro cliente, funcionário inexistente; 404", async () => {
    const r1 = await call(app, "POST", "/api/ordens-servico", admin, { clienteId: "nao-existe" });
    expect(r1.statusCode).toBe(400);
    expect(r1.json().error.details).toEqual([{ path: "clienteId", message: "Cliente não encontrado" }]);
    const r2 = await call(app, "POST", "/api/ordens-servico", admin, { clienteId: outroClienteId, veiculoId });
    expect(r2.json().error.details).toEqual([{ path: "veiculoId", message: "Veículo não pertence ao cliente" }]);
    const r3 = await call(app, "POST", "/api/ordens-servico", admin, { clienteId, funcionarioIds: ["nao-existe"] });
    expect(r3.json().error.details).toEqual([{ path: "funcionarioIds", message: "Funcionário não encontrado" }]);
    const a = await criarOs({ veiculoId });
    // trocar o cliente mantendo o veículo do cliente antigo
    expect((await call(app, "PATCH", os(a.numero), admin, { clienteId: outroClienteId })).statusCode).toBe(400);
    expect((await call(app, "GET", os(999), admin)).statusCode).toBe(404);
    expect((await call(app, "PATCH", os(999), admin, { nf: "1" })).statusCode).toBe(404);
  });
});

describe("itens, totais, desconto e conversão", () => {
  it("recalcula totais/solda; desconto percentual gravado em R$; desconto não passa do total; orçamento → OS", async () => {
    const o = await criarOs({ tipo: "ORCAMENTO" });
    let d = await ok("POST", os(o.numero, "/servicos"), { quantidade: 1.5, descricao: "Recuperar feixe", valorUnitario: 100.33, solda: true });
    expect(d.servicos[0]).toMatchObject({ quantidade: 1.5, valorUnitario: 100.33, valorTotal: 150.5, solda: true });
    d = await ok("POST", os(o.numero, "/servicos"), { quantidade: 2, descricao: "Mão de obra", valorUnitario: 50 });
    d = await ok("POST", os(o.numero, "/materiais"), { quantidade: 3, descricao: "Grampo", valorUnitario: 12.5 });
    expect(d).toMatchObject({ totalServicos: 250.5, totalMateriais: 37.5, totalGeral: 288, totalSolda: 150.5, totalComDesconto: 288 });

    d = await ok("PUT", os(o.numero, "/desconto"), { tipo: "PERCENTUAL", valor: 10 });
    expect(d).toMatchObject({ descontoTipo: "PERCENTUAL", desconto: 28.8, totalComDesconto: 259.2 });
    const tooMuch = await call(app, "PUT", os(o.numero, "/desconto"), admin, { tipo: "VALOR", valor: 300 });
    expect(tooMuch.statusCode).toBe(400);
    expect(tooMuch.json().error.code).toBe("DESCONTO_MAIOR_QUE_TOTAL");

    // mudar item não recalcula o desconto (R$ fixo)
    const sId = d.servicos.find((s: { descricao: string }) => s.descricao === "Mão de obra").id;
    d = await ok("PATCH", os(o.numero, `/servicos/${sId}`), { quantidade: 1, solda: true });
    expect(d).toMatchObject({ totalServicos: 200.5, totalSolda: 200.5, totalGeral: 238, desconto: 28.8, totalComDesconto: 209.2 });
    // ...mas não fica maior que o total
    for (const s of d.servicos) d = await ok("DELETE", os(o.numero, `/servicos/${s.id}`));
    const mId = d.materiais[0].id;
    d = await ok("PATCH", os(o.numero, `/materiais/${mId}`), { valorUnitario: 5 });
    expect(d).toMatchObject({ totalGeral: 15, desconto: 15, totalComDesconto: 0, totalSolda: 0 });
    d = await ok("DELETE", os(o.numero, "/desconto"));
    expect(d).toMatchObject({ descontoTipo: null, desconto: 0, totalComDesconto: 15 });

    expect((await call(app, "PATCH", os(o.numero, "/servicos/nao-existe"), admin, { quantidade: 1 })).statusCode).toBe(404);
    const conv = await ok("POST", os(o.numero, "/converter"));
    expect(conv).toMatchObject({ numero: o.numero, tipo: "SERVICO", materiais: [{ id: mId }] });
    const again = await call(app, "POST", os(o.numero, "/converter"), admin);
    expect(again.statusCode).toBe(409);
    expect(again.json().error.code).toBe("OS_JA_SERVICO");
  });
});

describe("pagamentos", () => {
  it("pix à vista/dinheiro pagos; boleto e pix parcelado em parcelas; débito/crédito com taxa; status e VENCIDO", async () => {
    const o = await criarOs();
    let d = await ok("POST", os(o.numero, "/pagamentos"), { tipo: "PIX", valor: 50 });
    expect(d.pagamentos[0]).toMatchObject({ tipo: "PIX", aVista: true, parcelaNumero: 1, parcelaTotal: 1, vencimento: null, valor: 50, valorLiquido: 50, status: "PAGO", pagoEm: todaySP() });
    d = await ok("POST", os(o.numero, "/pagamentos"), { tipo: "DINHEIRO", valor: 10 });
    d = await ok("POST", os(o.numero, "/pagamentos"), { tipo: "BOLETO", valor: 100, parcelas: 3, vencimentos: ["2020-01-10", "2099-02-10", null] });
    const boletos = d.pagamentos.filter((p: { tipo: string }) => p.tipo === "BOLETO");
    expect(boletos.map((p: { valor: number; parcelaNumero: number; parcelaTotal: number; status: string; vencimento: string | null }) => [p.parcelaNumero, p.parcelaTotal, p.valor, p.vencimento, p.status])).toEqual([
      [1, 3, 33.33, "2020-01-10", "VENCIDO"],
      [2, 3, 33.33, "2099-02-10", "PENDENTE"],
      [3, 3, 33.34, null, "PENDENTE"],
    ]);
    d = await ok("POST", os(o.numero, "/pagamentos"), { tipo: "PIX", parcelado: true, valor: 20, parcelas: 2 });
    expect(d.pagamentos.filter((p: { tipo: string; aVista: boolean }) => p.tipo === "PIX" && !p.aVista)).toHaveLength(2);
    d = await ok("POST", os(o.numero, "/pagamentos"), { tipo: "CREDITO", valor: 1000, taxaPercentual: 2.99, parcelasCredito: 6 });
    expect(d.pagamentos.at(-1)).toMatchObject({ tipo: "CREDITO", parcelaNumero: 1, parcelaTotal: 6, taxaPercentual: 2.99, valor: 1000, valorLiquido: 970.1, status: "PENDENTE" });
    d = await ok("POST", os(o.numero, "/pagamentos"), { tipo: "DEBITO", valor: 100, taxaPercentual: 1 });
    expect(d.pagamentos.at(-1)).toMatchObject({ parcelaTotal: 1, valorLiquido: 99 });
    // igual ao postomolas: soma de TODOS os pagamentos (líquido), qualquer status
    expect(d.totalPago).toBe(1249.1);
    expect(d.tiposPagamento.sort()).toEqual(["BOLETO", "CREDITO", "DEBITO", "DINHEIRO", "PIX"]);

    const credito = d.pagamentos.find((p: { tipo: string }) => p.tipo === "CREDITO");
    d = await ok("PATCH", os(o.numero, `/pagamentos/${credito.id}`), { status: "PAGO" });
    expect(d.pagamentos.find((p: { id: string }) => p.id === credito.id)).toMatchObject({ status: "PAGO", pagoEm: todaySP() });
    expect(d.totalPago).toBe(1249.1);
    d = await ok("PATCH", os(o.numero, `/pagamentos/${credito.id}`), { status: "PENDENTE" });
    expect(d.pagamentos.find((p: { id: string }) => p.id === credito.id)).toMatchObject({ status: "PENDENTE", pagoEm: null });
    d = await ok("DELETE", os(o.numero, `/pagamentos/${credito.id}`));
    expect(d.pagamentos.some((p: { id: string }) => p.id === credito.id)).toBe(false);

    const bad = await call(app, "POST", os(o.numero, "/pagamentos"), admin, { tipo: "DEBITO", valor: 10 });
    expect(bad.statusCode).toBe(400);
    const outra = await criarOs();
    expect((await call(app, "DELETE", os(outra.numero, `/pagamentos/${boletos[0].id}`), admin)).statusCode).toBe(404);
  });
});

describe("pendências", () => {
  it("cria, edita, alterna status e exclui", async () => {
    const o = await criarOs();
    let d = await ok("POST", os(o.numero, "/pendencias"), { descricao: "Trocar bucha", dataRetorno: "2026-12-30" });
    const id = d.pendencias[0].id;
    expect(d.pendencias[0]).toMatchObject({ descricao: "Trocar bucha", dataRetorno: "2026-12-30", status: "PENDENTE" });
    d = await ok("PATCH", os(o.numero, `/pendencias/${id}`), { status: "REALIZADO", descricao: "Trocar buchas" });
    expect(d.pendencias[0]).toMatchObject({ status: "REALIZADO", descricao: "Trocar buchas" });
    d = await ok("DELETE", os(o.numero, `/pendencias/${id}`));
    expect(d.pendencias).toEqual([]);
    expect((await call(app, "POST", os(o.numero, "/pendencias"), admin, { descricao: "" })).statusCode).toBe(400);
  });
});

describe("lista e gráfico", () => {
  it("filtra por tipo, data/ano/mês, placa e cliente; ordem número desc; resumo do filtro", async () => {
    const a = await criarOs({ data: "2026-03-10", placa: "AAA1111" });
    await ok("POST", os(a.numero, "/servicos"), { quantidade: 1, descricao: "S", valorUnitario: 100, solda: true });
    await ok("PUT", os(a.numero, "/desconto"), { tipo: "VALOR", valor: 10 });
    await ok("POST", os(a.numero, "/pagamentos"), { tipo: "PIX", valor: 10 });
    const b = await criarOs({ data: "2026-03-20", veiculoId });
    await ok("POST", os(b.numero, "/materiais"), { quantidade: 2, descricao: "M", valorUnitario: 25 });
    await ok("POST", os(b.numero, "/pagamentos"), { tipo: "BOLETO", valor: 30, parcelas: 1, vencimentos: [null] });
    await criarOs({ data: "2026-04-01", clienteId: outroClienteId });
    await criarOs({ tipo: "ORCAMENTO", data: "2026-03-15" });

    const list = await call(app, "GET", "/api/ordens-servico?ano=2026&mes=3", admin);
    expect(list.statusCode).toBe(200);
    expect(list.json().data.map((o: { numero: number }) => o.numero)).toEqual([b.numero, a.numero]);
    expect(list.json().data[1]).toMatchObject({ placa: "AAA1111", totalGeral: 100, desconto: 10, totalComDesconto: 90, tiposPagamento: ["PIX"], totalPago: 10, codigo: `2026-${String(a.numero).padStart(4, "0")}` });
    expect(list.json().data[0]).toMatchObject({ placa: "ABC1D23", modelo: "VOLVO FH", totalMateriais: 50, totalPago: 30 });
    expect(list.json().resumo).toEqual({ quantidade: 2, totalServicos: 100, totalMateriais: 50, totalGeral: 150, desconto: 10, totalComDesconto: 140, totalPago: 40 });
    expect(list.json().meta).toEqual({ page: 1, pageSize: 15, total: 2, totalPages: 1 });

    const nums = async (qs: string) => (await call(app, "GET", `/api/ordens-servico?${qs}`, admin)).json().data.map((o: { numero: number }) => o.numero);
    expect(await nums("data=2026-03-20")).toEqual([b.numero]);
    expect(await nums("placa=abc-1d")).toEqual([b.numero]);
    expect(await nums("placa=aaa")).toEqual([a.numero]);
    expect(await nums("cliente=outro")).toEqual([3]);
    expect(await nums(`clienteId=${clienteId}&ano=2026`)).toEqual([b.numero, a.numero]);
    expect(await nums("tipo=ORCAMENTO")).toEqual([4]);

    const g = await call(app, "GET", "/api/ordens-servico/graficos/mensal?ano=2026", admin);
    expect(g.statusCode).toBe(200);
    expect(g.json().data).toHaveLength(12);
    expect(g.json().data[2]).toEqual({ mes: 3, totalOs: 2, totalServicos: 100, totalMateriais: 50, totalGeral: 150, desconto: 10, totalComDesconto: 140, totalSolda: 100 });
    expect(g.json().data[3]).toMatchObject({ mes: 4, totalOs: 1, totalGeral: 0 });
    expect(g.json().data[0]).toMatchObject({ mes: 1, totalOs: 0 });
  });
});

describe("exclusões e vínculos", () => {
  it("exclui OS; cliente/veículo com OS não podem ser excluídos", async () => {
    const o = await criarOs({ veiculoId });
    const c = await call(app, "DELETE", `/api/clientes/${clienteId}`, admin);
    expect(c.statusCode).toBe(409);
    expect(c.json().error.code).toBe("CLIENTE_HAS_OS");
    const v = await call(app, "DELETE", `/api/veiculos/${veiculoId}`, admin);
    expect(v.statusCode).toBe(409);
    expect(v.json().error.code).toBe("VEICULO_HAS_OS");
    await ok("POST", os(o.numero, "/servicos"), { quantidade: 1, descricao: "S", valorUnitario: 1 });
    expect((await call(app, "DELETE", os(o.numero), admin)).statusCode).toBe(204);
    expect(await prisma.osServico.count()).toBe(0);
    expect((await call(app, "DELETE", `/api/clientes/${clienteId}`, admin)).statusCode).toBe(204);
  });

  it("documento de cliente vincula só OS do mesmo cliente; filtro por OS; excluir a OS desvincula", async () => {
    const o = await criarOs();
    const outra = await criarOs({ clienteId: outroClienteId });
    const tipo = (await call(app, "POST", "/api/clientes/doc-tipos", admin, { nome: "NF" })).json().id;
    const up = (fields: Record<string, string>) => {
      const mp = multipart([{ name: "nf.pdf", content: PDF }], fields);
      return app.inject({ method: "POST", url: `/api/clientes/${clienteId}/documentos`, payload: mp.payload, headers: { ...mp.headers, cookie: admin } });
    };
    const bad = await up({ tipoId: tipo, osNumero: String(outra.numero) });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.details).toEqual([{ path: "osNumero", message: "OS não encontrada para este cliente" }]);
    const r = await up({ tipoId: tipo, osNumero: String(o.numero) });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.json().data[0].osNumero).toBe(o.numero);
    expect(r.json().data[0].osCodigo).toMatch(/^\d{4}-\d{4}$/);
    await up({ tipoId: tipo });
    const filtered = await call(app, "GET", `/api/clientes/${clienteId}/documentos?osNumero=${o.numero}`, admin);
    expect(filtered.json().meta.total).toBe(1);
    const docId = r.json().data[0].id;
    const unlink = await call(app, "PATCH", `/api/clientes/${clienteId}/documentos/${docId}`, admin, { osNumero: null });
    expect(unlink.json().osNumero).toBeNull();
    expect(unlink.json().osCodigo).toBeNull();
    await call(app, "PATCH", `/api/clientes/${clienteId}/documentos/${docId}`, admin, { osNumero: o.numero });
    await call(app, "DELETE", os(o.numero), admin);
    expect((await prisma.documento.findUnique({ where: { id: docId } }))!.osNumero).toBeNull();
  });
});

describe("permissões", () => {
  it("como no postomolas: ordens_servico.ver faz tudo na OS, menos excluir; excluir é separado", async () => {
    const o = await criarOs({ tipo: "ORCAMENTO" });
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.ORDENS_SERVICO_VER] });
    await createTestUser({ email: "exc@t.local", groupKey: "EXC", permissions: [PERMISSIONS.ORDENS_SERVICO_EXCLUIR] });
    await createTestUser({ email: "nada@t.local", groupKey: "NADA", permissions: [PERMISSIONS.COBRANCAS_VER] });
    const ver = await loginAs(app, "ver@t.local");
    const exc = await loginAs(app, "exc@t.local");
    const nada = await loginAs(app, "nada@t.local");
    const st = async (method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, cookie: string, body?: object) =>
      (await call(app, method, url, cookie, body)).statusCode;

    expect(await st("GET", "/api/ordens-servico", ver)).toBe(200);
    expect(await st("GET", os(o.numero), ver)).toBe(200);
    expect(await st("GET", "/api/ordens-servico/graficos/mensal?ano=2026", ver)).toBe(200);
    expect(await st("POST", "/api/ordens-servico", ver, { clienteId })).toBe(201);
    expect(await st("PATCH", os(o.numero), ver, { nf: "1" })).toBe(200);
    expect(await st("POST", os(o.numero, "/servicos"), ver, { quantidade: 1, descricao: "S", valorUnitario: 100 })).toBe(201);
    expect(await st("POST", os(o.numero, "/materiais"), ver, { quantidade: 1, descricao: "M", valorUnitario: 10 })).toBe(201);
    expect(await st("PUT", os(o.numero, "/desconto"), ver, { tipo: "VALOR", valor: 5 })).toBe(200);
    expect(await st("POST", os(o.numero, "/pagamentos"), ver, { tipo: "PIX", valor: 10 })).toBe(201);
    expect(await st("POST", os(o.numero, "/pendencias"), ver, { descricao: "Voltar", dataRetorno: "2026-12-20" })).toBe(201);
    expect(await st("POST", os(o.numero, "/converter"), ver)).toBe(200);
    expect(await st("DELETE", os(o.numero), ver)).toBe(403);

    expect(await st("GET", "/api/ordens-servico", exc)).toBe(403);
    expect(await st("DELETE", os(o.numero), exc)).toBe(204);
    expect(await st("POST", "/api/ordens-servico", nada, { clienteId })).toBe(403);
  });
});
