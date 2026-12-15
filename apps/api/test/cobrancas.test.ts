import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS, todaySP } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;
let admin: string;
let silva: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
  silva = (await prisma.cliente.create({ data: { nome: "Transportes Silva", razaoSocial: "Silva" } })).id;
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

async function os(body: Record<string, unknown>, pagamentos: Record<string, unknown>[]) {
  const r = await call(app, "POST", "/api/ordens-servico", admin, { clienteId: silva, ...body });
  expect(r.statusCode, r.body).toBe(201);
  for (const p of pagamentos) {
    const pr = await call(app, "POST", `/api/ordens-servico/${r.json().numero}/pagamentos`, admin, p);
    expect(pr.statusCode, pr.body).toBe(201);
  }
  return r.json().numero as number;
}

describe("cobranças", () => {
  it("abas boleto/pix parcelado, só OS de serviço, filtros, VENCIDO, resumo e marcar pago", async () => {
    const cli2 = (await prisma.cliente.create({ data: { nome: "Fretes Zeta", razaoSocial: "Zeta" } })).id;
    const n1 = await os({ data: "2026-01-05", nf: "NF-100", placa: "AAA1111" }, [
      { tipo: "BOLETO", valor: 300, parcelas: 3, vencimentos: ["2020-02-10", "2099-03-10", null] },
      { tipo: "PIX", valor: 50 }, // à vista: fora
      { tipo: "DINHEIRO", valor: 5 }, // fora
    ]);
    const n2 = await os({ data: "2026-02-01", clienteId: cli2, nfs: "S-9" }, [
      { tipo: "PIX", parcelado: true, valor: 100, parcelas: 2, vencimentos: ["2099-03-01", "2099-04-01"] },
    ]);
    await os({ tipo: "ORCAMENTO", data: "2026-01-01" }, [{ tipo: "BOLETO", valor: 10 }]); // orçamento: fora

    const boletos = await call(app, "GET", "/api/cobrancas?tipo=BOLETO", admin);
    expect(boletos.statusCode).toBe(200);
    const b = boletos.json();
    expect(b.meta.total).toBe(3);
    expect(b.data.map((c: { parcelaNumero: number; status: string; vencimento: string | null }) => [c.parcelaNumero, c.status, c.vencimento])).toEqual([
      [1, "VENCIDO", "2020-02-10"],
      [2, "PENDENTE", "2099-03-10"],
      [3, "PENDENTE", null],
    ]);
    expect(b.data[0]).toMatchObject({ osNumero: n1, nf: "NF-100", placa: "AAA1111", cliente: { nome: "Transportes Silva" }, osCodigo: "2026-0001", dataOs: "2026-01-05", tipo: "BOLETO", parcelaTotal: 3, valor: 100 });
    expect(b.resumo).toEqual({ pendente: 200, vencido: 100, pago: 0 });

    const pix = (await call(app, "GET", "/api/cobrancas?tipo=PIX", admin)).json();
    expect(pix.data.map((c: { osNumero: number }) => c.osNumero)).toEqual([n2, n2]);

    const total = async (qs: string) => (await call(app, "GET", `/api/cobrancas?${qs}`, admin)).json().meta.total;
    expect(await total("tipo=BOLETO&status=VENCIDO")).toBe(1);
    expect(await total("tipo=BOLETO&status=PENDENTE")).toBe(2);
    expect(await total(`tipo=BOLETO&os=${n1}`)).toBe(3);
    // 'contém' sobre o texto do número (como no postomolas): n1 = 1, n2 = 2
    expect(await total("tipo=PIX&os=2")).toBe(2);
    expect(await total("tipo=BOLETO&os=2")).toBe(0);
    expect(await total("tipo=BOLETO&os=99")).toBe(0);
    // código AAAA-NNNN (ano da data da OS + número com 4 dígitos), também 'contém'
    expect(await total("tipo=BOLETO&os=2026-0001")).toBe(3);
    expect(await total("tipo=BOLETO&os=0001")).toBe(3);
    expect(await total("tipo=PIX&os=26-000")).toBe(2);
    expect(await total("tipo=PIX&os=2025-0002")).toBe(0);
    expect(await total("tipo=BOLETO&nf=nf-1")).toBe(3);
    expect(await total("tipo=PIX&nfs=s-9")).toBe(2);
    expect(await total("tipo=BOLETO&placa=aaa")).toBe(3);
    expect(await total("tipo=PIX&cliente=zeta")).toBe(2);
    expect(await total("tipo=BOLETO&cliente=zeta")).toBe(0);
    // ano/mês sobre vencimento; sem vencimento usa a data da OS
    expect(await total("tipo=BOLETO&ano=2099&mes=3")).toBe(1);
    expect(await total("tipo=BOLETO&ano=2026&mes=1")).toBe(1);
    expect(await total("tipo=BOLETO&ano=2020")).toBe(1);

    const id = b.data[0].pagamentoId;
    const paid = await call(app, "PATCH", `/api/cobrancas/${id}`, admin, { status: "PAGO" });
    expect(paid.statusCode, paid.body).toBe(200);
    expect(paid.json()).toMatchObject({ pagamentoId: id, status: "PAGO", pagoEm: todaySP() });
    expect((await call(app, "GET", "/api/cobrancas?tipo=BOLETO", admin)).json().resumo).toEqual({ pendente: 200, vencido: 0, pago: 100 });
    // pagamento à vista não é cobrança
    const aVista = await prisma.osPagamento.findFirst({ where: { aVista: true } });
    expect((await call(app, "PATCH", `/api/cobrancas/${aVista!.id}`, admin, { status: "PENDENTE" })).statusCode).toBe(404);

    const g = await call(app, "GET", "/api/cobrancas/grafico?ano=2099&tipo=BOLETO", admin);
    expect(g.statusCode).toBe(200);
    expect(g.json().data).toHaveLength(12);
    expect(g.json().data[2]).toEqual({ mes: 3, pendente: 100, vencido: 0, pago: 0 });
    const g2020 = (await call(app, "GET", "/api/cobrancas/grafico?ano=2020&tipo=BOLETO", admin)).json();
    expect(g2020.data[1]).toEqual({ mes: 2, pendente: 0, vencido: 0, pago: 100 });
  });

  it("permissões cobrancas.ver / cobrancas.editar", async () => {
    await os({}, [{ tipo: "BOLETO", valor: 10 }]);
    const pid = (await prisma.osPagamento.findFirst())!.id;
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.COBRANCAS_VER] });
    await createTestUser({ email: "os@t.local", groupKey: "OS", permissions: [PERMISSIONS.ORDENS_SERVICO_VER] });
    const ver = await loginAs(app, "ver@t.local");
    const osUser = await loginAs(app, "os@t.local");
    expect((await call(app, "GET", "/api/cobrancas?tipo=BOLETO", ver)).statusCode).toBe(200);
    expect((await call(app, "PATCH", `/api/cobrancas/${pid}`, ver, { status: "PAGO" })).statusCode).toBe(403);
    expect((await call(app, "GET", "/api/cobrancas?tipo=BOLETO", osUser)).statusCode).toBe(403);
    expect((await call(app, "GET", "/api/cobrancas", ver)).statusCode).toBe(400);
  });
});
