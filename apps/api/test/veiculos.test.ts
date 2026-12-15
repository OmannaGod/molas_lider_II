import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;
let admin: string;
let clienteId: string;
let outroId: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
  clienteId = (await prisma.cliente.create({ data: { nome: "Cliente A", razaoSocial: "A LTDA" } })).id;
  outroId = (await prisma.cliente.create({ data: { nome: "Cliente B", razaoSocial: "B LTDA" } })).id;
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

const base = () => `/api/clientes/${clienteId}/veiculos`;

describe("veículos", () => {
  it("cria normalizado, lista por modelo, edita e exclui", async () => {
    const r1 = await call(app, "POST", base(), admin, { modelo: "volvo fh", placa: "abc-1234" });
    expect(r1.statusCode, r1.body).toBe(201);
    expect(r1.json()).toMatchObject({ clienteId, modelo: "VOLVO FH", placa: "ABC1234" });
    await call(app, "POST", base(), admin, { modelo: "Scania", placa: "XYZ1D23" });

    const list = await call(app, "GET", base(), admin);
    expect(list.statusCode).toBe(200);
    expect(list.json().data.map((v: { modelo: string }) => v.modelo)).toEqual(["SCANIA", "VOLVO FH"]);

    const upd = await call(app, "PATCH", `/api/veiculos/${r1.json().id}`, admin, { placa: "abc 9999" });
    expect(upd.statusCode, upd.body).toBe(200);
    expect(upd.json()).toMatchObject({ modelo: "VOLVO FH", placa: "ABC9999" });

    expect((await call(app, "DELETE", `/api/veiculos/${r1.json().id}`, admin)).statusCode).toBe(204);
    expect(await prisma.veiculo.count()).toBe(1);
  });

  it("placa única no sistema (mesmo em outro formato e outro cliente): 409 PLACA_IN_USE", async () => {
    await call(app, "POST", `/api/clientes/${outroId}/veiculos`, admin, { modelo: "X", placa: "ABC1234" });
    const dup = await call(app, "POST", base(), admin, { modelo: "Y", placa: "abc-1234" });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error).toMatchObject({ code: "PLACA_IN_USE", details: [{ path: "placa" }] });

    const own = await call(app, "POST", base(), admin, { modelo: "Y", placa: "DEF5678" });
    const upd = await call(app, "PATCH", `/api/veiculos/${own.json().id}`, admin, { placa: "abc1234" });
    expect(upd.statusCode).toBe(409);
    expect(upd.json().error.code).toBe("PLACA_IN_USE");
    // mesma placa do próprio veículo: ok
    expect((await call(app, "PATCH", `/api/veiculos/${own.json().id}`, admin, { placa: "DEF-5678" })).statusCode).toBe(200);
  });

  it("validação e 404", async () => {
    const bad = await call(app, "POST", base(), admin, { modelo: "", placa: "AB12" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.details.map((d: { path: string }) => d.path).sort()).toEqual(["modelo", "placa"]);
    expect((await call(app, "POST", "/api/clientes/nao-existe/veiculos", admin, { modelo: "X", placa: "ABC1234" })).statusCode).toBe(404);
    expect((await call(app, "GET", "/api/clientes/nao-existe/veiculos", admin)).statusCode).toBe(404);
    expect((await call(app, "PATCH", "/api/veiculos/nao-existe", admin, { modelo: "X" })).statusCode).toBe(404);
    expect((await call(app, "DELETE", "/api/veiculos/nao-existe", admin)).statusCode).toBe(404);
  });

  it("permissões: clientes.ver lista; clientes.editar escreve", async () => {
    await createTestUser({ email: "ver@t.local", groupKey: "VER", permissions: [PERMISSIONS.CLIENTES_VER] });
    await createTestUser({ email: "ed@t.local", groupKey: "ED", permissions: [PERMISSIONS.CLIENTES_EDITAR] });
    const ver = await loginAs(app, "ver@t.local");
    const ed = await loginAs(app, "ed@t.local");
    expect((await call(app, "GET", base(), ver)).statusCode).toBe(200);
    expect((await call(app, "POST", base(), ver, { modelo: "X", placa: "ABC1234" })).statusCode).toBe(403);
    const created = await call(app, "POST", base(), ed, { modelo: "X", placa: "ABC1234" });
    expect(created.statusCode).toBe(201);
    expect((await call(app, "PATCH", `/api/veiculos/${created.json().id}`, ver, { modelo: "Y" })).statusCode).toBe(403);
    expect((await call(app, "DELETE", `/api/veiculos/${created.json().id}`, ed)).statusCode).toBe(204);
  });
});
