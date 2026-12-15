import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { ALL_PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;
let admin: string; // cookie
let adminGroupId: string;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  adminGroupId = (await prisma.role.findUniqueOrThrow({ where: { key: "ADMIN" } })).id;
  app = await makeApp();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

const req = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, cookie?: string, payload?: unknown) =>
  call(app, method, url, cookie, payload);

async function createGroup(body: object) {
  const res = await req("POST", "/api/groups", admin, body);
  expect(res.statusCode).toBe(201);
  return res.json();
}

describe("permissões de acesso", () => {
  it("sem sessão -> 401", async () => {
    expect((await req("GET", "/api/groups")).statusCode).toBe(401);
    expect((await req("GET", "/api/permissions")).statusCode).toBe(401);
  });

  it("sem permissão -> 403", async () => {
    await createTestUser({ email: "nada@t.local", groupKey: "NADA" });
    const c = await loginAs(app, "nada@t.local");
    expect((await req("GET", "/api/groups", c)).statusCode).toBe(403);
    expect((await req("POST", "/api/groups", c, { name: "X1" })).statusCode).toBe(403);
  });

  it("só grupo Administrador: não admin com todas as permissões de usuários e grupos -> 403 em tudo", async () => {
    await createTestUser({ email: "rh@t.local", groupKey: "RH", permissions: ALL_PERMISSIONS.filter((p) => /^(usuarios|grupos)\./.test(p)) });
    const c = await loginAs(app, "rh@t.local");
    expect((await req("GET", "/api/groups", c)).statusCode).toBe(403);
    expect((await req("GET", `/api/groups/${adminGroupId}`, c)).statusCode).toBe(403);
    expect((await req("POST", "/api/groups", c, { name: "Novo" })).statusCode).toBe(403);
    expect((await req("GET", "/api/permissions", c)).statusCode).toBe(403);
    expect((await req("GET", "/api/permissions", c)).json().error.code).toBe("FORBIDDEN");
  });
});

describe("GET /api/permissions", () => {
  it("catálogo agrupado por módulo", async () => {
    const res = await req("GET", "/api/permissions", admin);
    expect(res.statusCode).toBe(200);
    const { modules } = res.json();
    expect(modules[0]).toEqual({
      module: "ordens_servico",
      label: "Ordens de serviço e orçamentos",
      permissions: [
        { key: "ordens_servico.ver", label: "Ver ordens de serviço e orçamentos" },
        { key: "ordens_servico.criar", label: "Criar ordens de serviço e orçamentos" },
        { key: "ordens_servico.editar", label: "Editar ordens de serviço e orçamentos" },
        { key: "ordens_servico.excluir", label: "Excluir ordens de serviço e orçamentos" },
      ],
    });
    const keys = modules.flatMap((m: { permissions: { key: string }[] }) => m.permissions.map((p) => p.key));
    expect(keys.sort()).toEqual([...ALL_PERMISSIONS].sort());
  });
});

describe("CRUD de grupos", () => {
  it("cria, lê, atualiza e exclui", async () => {
    const g = await createGroup({ name: "Garçons", description: "Salão", permissions: ["clientes.ver"] });
    expect(g).toMatchObject({
      name: "Garçons",
      description: "Salão",
      isSystem: false,
      permissions: ["clientes.ver"],
      userCount: 0,
    });

    const got = await req("GET", `/api/groups/${g.id}`, admin);
    expect(got.json()).toMatchObject({ id: g.id, name: "Garçons" });

    const upd = await req("PATCH", `/api/groups/${g.id}`, admin, {
      name: "Atendimento",
      permissions: ["usuarios.ver", "clientes.ver"],
    });
    expect(upd.statusCode).toBe(200);
    expect(upd.json()).toMatchObject({
      name: "Atendimento",
      description: "Salão",
      permissions: ["clientes.ver", "usuarios.ver"],
    });

    expect((await req("DELETE", `/api/groups/${g.id}`, admin)).statusCode).toBe(204);
    expect((await req("GET", `/api/groups/${g.id}`, admin)).statusCode).toBe(404);
  });

  it("grupo inexistente -> 404", async () => {
    expect((await req("PATCH", "/api/groups/nao-existe", admin, { name: "Xyz" })).statusCode).toBe(404);
    expect((await req("DELETE", "/api/groups/nao-existe", admin)).statusCode).toBe(404);
  });

  it("validação: nome curto e permissão desconhecida -> 400", async () => {
    const res = await req("POST", "/api/groups", admin, { name: "A", permissions: ["nao.existe"] });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("nome duplicado (sem diferenciar maiúsculas) -> 409 GROUP_NAME_IN_USE", async () => {
    await createGroup({ name: "Cozinha" });
    const dup = await req("POST", "/api/groups", admin, { name: "COZINHA" });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe("GROUP_NAME_IN_USE");
    const other = await createGroup({ name: "Bar" });
    const ren = await req("PATCH", `/api/groups/${other.id}`, admin, { name: "cozinha" });
    expect(ren.statusCode).toBe(409);
    expect(ren.json().error.code).toBe("GROUP_NAME_IN_USE");
  });

  it("não exclui grupo com usuários -> 409 GROUP_HAS_USERS", async () => {
    const g = await createGroup({ name: "Caixa" });
    await createTestUser({ email: "c1@t.local" });
    await prisma.user.update({ where: { email: "c1@t.local" }, data: { roleId: g.id } });
    const res = await req("DELETE", `/api/groups/${g.id}`, admin);
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toMatchObject({ code: "GROUP_HAS_USERS", details: { userCount: 1 } });
  });
});

describe("grupo Administrador (sistema)", () => {
  it("vem com isSystem e todas as permissões", async () => {
    const res = await req("GET", `/api/groups/${adminGroupId}`, admin);
    expect(res.json()).toMatchObject({ name: "Administrador", isSystem: true, userCount: 1 });
    expect(res.json().permissions.sort()).toEqual([...ALL_PERMISSIONS].sort());
  });

  it("não pode excluir, renomear nem mudar permissões -> 409 SYSTEM_GROUP_PROTECTED", async () => {
    const attempts: [("DELETE" | "PATCH"), object | undefined][] = [
      ["DELETE", undefined],
      ["PATCH", { name: "Chefes" }],
      ["PATCH", { permissions: ["clientes.ver"] }],
    ];
    for (const [method, body] of attempts) {
      const res = await req(method, `/api/groups/${adminGroupId}`, admin, body);
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe("SYSTEM_GROUP_PROTECTED");
    }
  });

  it("descrição pode ser editada; mandar o mesmo nome não é erro", async () => {
    const res = await req("PATCH", `/api/groups/${adminGroupId}`, admin, { name: "Administrador", description: "Donos" });
    expect(res.statusCode).toBe(200);
    expect(res.json().description).toBe("Donos");
  });
});

describe("listagem", () => {
  it("pagina, busca por nome (sem maiúsculas) e ordena por nome", async () => {
    for (const name of ["Zeladoria", "Bar", "Cozinha", "Caixa"]) await createGroup({ name });
    const p1 = await req("GET", "/api/groups?page=1&pageSize=2", admin);
    expect(p1.json().meta).toEqual({ page: 1, pageSize: 2, total: 5, totalPages: 3 });
    expect(p1.json().data.map((g: { name: string }) => g.name)).toEqual(["Administrador", "Bar"]);

    const s = await req("GET", "/api/groups?search=CA", admin);
    expect(s.json().data.map((g: { name: string }) => g.name)).toEqual(["Caixa"]);
    expect((await req("GET", "/api/groups?search=%25", admin)).json().meta.total).toBe(0);
    expect((await req("GET", "/api/groups?search=C_ixa", admin)).json().meta.total).toBe(0);

    const empty = await req("GET", "/api/groups?page=99", admin);
    expect(empty.json()).toMatchObject({ data: [], meta: { page: 99, total: 5 } });
  });

  it("query inválida -> 400", async () => {
    expect((await req("GET", "/api/groups?pageSize=1000", admin)).statusCode).toBe(400);
  });
});
