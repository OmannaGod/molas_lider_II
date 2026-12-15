import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;
let admin: string;
let silva: string;
let zeta: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
  silva = (await prisma.cliente.create({ data: { nome: "Transportes Silva", razaoSocial: "Silva Cargas LTDA", documento: "11222333000181", email: "x@silva.com" } })).id;
  zeta = (await prisma.cliente.create({ data: { nome: "Fretes Zeta", tipo: "FISICA", documento: "52998224725" } })).id;
  await prisma.veiculo.create({ data: { clienteId: silva, modelo: "VOLVO FH", placa: "ABC1D23" } });
  await prisma.veiculo.create({ data: { clienteId: silva, modelo: "SCANIA", placa: "XYZ9999" } });
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

describe("lookup de clientes (seleção na OS)", () => {
  it("busca enxuta por nome, razão social, documento e placa; só id/nome/documento/placas", async () => {
    const r = await call(app, "GET", "/api/lookup/clientes", admin);
    expect(r.statusCode).toBe(200);
    expect(r.json().data).toEqual([
      { id: zeta, nome: "Fretes Zeta", tipo: "FISICA", documento: "52998224725", placas: [] },
      { id: silva, nome: "Transportes Silva", tipo: "JURIDICA", documento: "11222333000181", placas: ["ABC1D23", "XYZ9999"] },
    ]);
    const ids = async (q: string) => (await call(app, "GET", `/api/lookup/clientes?q=${encodeURIComponent(q)}`, admin)).json().data.map((c: { id: string }) => c.id);
    expect(await ids("cargas")).toEqual([silva]);
    expect(await ids("529.982")).toEqual([zeta]);
    expect(await ids("xyz-99")).toEqual([silva]);
    expect(await ids("%")).toEqual([]);
    expect((await call(app, "GET", "/api/lookup/clientes?limit=1", admin)).json().data).toHaveLength(1);
    expect((await call(app, "GET", "/api/lookup/clientes?limit=51", admin)).statusCode).toBe(400);
  });

  it("veículos do cliente (id, modelo, placa); 404 cliente inexistente", async () => {
    const r = await call(app, "GET", `/api/lookup/clientes/${silva}/veiculos`, admin);
    expect(r.json().data).toEqual([
      { id: expect.any(String), modelo: "SCANIA", placa: "XYZ9999" },
      { id: expect.any(String), modelo: "VOLVO FH", placa: "ABC1D23" },
    ]);
    expect((await call(app, "GET", "/api/lookup/clientes/nao-existe/veiculos", admin)).statusCode).toBe(404);
  });

  it("OS do cliente (numero, data, tipo, placa) com busca por número (contém) ou placa", async () => {
    const v = await prisma.veiculo.findFirstOrThrow({ where: { placa: "ABC1D23" } });
    const mk = (data: object) => prisma.ordemServico.create({ data: { clienteId: silva, data: new Date("2026-03-01T00:00:00Z"), ...data } });
    for (let i = 0; i < 11; i++) await mk({ placa: "AAA0000" }); // 1..11
    await mk({ veiculoId: v.id, tipo: "ORCAMENTO" }); // 12
    await prisma.ordemServico.create({ data: { clienteId: zeta, data: new Date("2026-03-01T00:00:00Z") } }); // 13, outro cliente

    const all = (await call(app, "GET", `/api/lookup/clientes/${silva}/ordens-servico`, admin)).json().data;
    expect(all).toHaveLength(12);
    expect(all[0]).toEqual({ numero: 12, codigo: "2026-0012", data: "2026-03-01", tipo: "ORCAMENTO", placa: "ABC1D23", modelo: "VOLVO FH" });
    const nums = async (q: string) =>
      (await call(app, "GET", `/api/lookup/clientes/${silva}/ordens-servico?q=${encodeURIComponent(q)}`, admin)).json().data.map((o: { numero: number }) => o.numero);
    expect(await nums("1")).toEqual([12, 11, 10, 1]);
    expect(await nums("abc-1d")).toEqual([12]);
    expect(await nums("13")).toEqual([]);
    expect(await nums("2026-001")).toEqual([12, 11, 10]);
    expect(await nums("0005")).toEqual([5]);
    expect((await call(app, "GET", "/api/lookup/clientes/nao-existe/ordens-servico", admin)).statusCode).toBe(404);
  });

  it("permissões: OS ou clientes.ver; nada para quem não tem", async () => {
    await createTestUser({ email: "os@t.local", groupKey: "OS", permissions: [PERMISSIONS.ORDENS_SERVICO_CRIAR] });
    await createTestUser({ email: "cli@t.local", groupKey: "CLI", permissions: [PERMISSIONS.CLIENTES_VER] });
    await createTestUser({ email: "forn@t.local", groupKey: "FORN", permissions: [PERMISSIONS.FORNECEDORES_VER] });
    const os = await loginAs(app, "os@t.local");
    const cli = await loginAs(app, "cli@t.local");
    const forn = await loginAs(app, "forn@t.local");
    expect((await call(app, "GET", "/api/lookup/clientes", os)).statusCode).toBe(200);
    expect((await call(app, "GET", `/api/lookup/clientes/${silva}/veiculos`, os)).statusCode).toBe(200);
    expect((await call(app, "GET", "/api/clientes", os)).statusCode).toBe(403);
    expect((await call(app, "GET", `/api/lookup/clientes/${silva}/ordens-servico`, cli)).statusCode).toBe(200);
    expect((await call(app, "GET", "/api/lookup/clientes", forn)).statusCode).toBe(403);
    expect((await call(app, "GET", `/api/lookup/clientes/${silva}/ordens-servico`, forn)).statusCode).toBe(403);
  });
});
