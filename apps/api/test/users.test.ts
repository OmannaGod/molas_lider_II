import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { seedDatabase } from "../src/modules/rbac/seed";
import { deleteUser, updateUser } from "../src/modules/users/service";
import {
  ADMIN,
  TEST_PASSWORD,
  call,
  createTestUser,
  loginAs,
  makeApp,
  resetDb,
  signIn,
  testPrisma as prisma,
} from "./helpers";

let app: FastifyInstance;
let admin: string; // cookie do admin do seed
let adminId: string;
let adminGroupId: string;
let groupId: string; // grupo comum "Garçons"

const req = (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, cookie?: string, payload?: unknown) =>
  call(app, method, url, cookie, payload);

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  const adminUser = await prisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
  adminId = adminUser.id;
  adminGroupId = adminUser.roleId!;
  groupId = (await prisma.role.create({ data: { key: "GARCONS", name: "Garçons" } })).id;
  app = await makeApp();
  admin = await loginAs(app, ADMIN.email, ADMIN.password);
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

async function createUser(body: Record<string, unknown> = {}) {
  const res = await req("POST", "/api/users", admin, {
    name: "Maria Silva",
    email: "maria@t.local",
    password: "SenhaMaria#1",
    groupId,
    ...body,
  });
  expect(res.statusCode).toBe(201);
  return res.json();
}

describe("acesso", () => {
  it("sem sessão -> 401; sem usuarios.ver -> 403", async () => {
    expect((await req("GET", "/api/users")).statusCode).toBe(401);
    await createTestUser({ email: "g@t.local", groupKey: "SO_GRUPOS", permissions: ["grupos.ver"] });
    const c = await loginAs(app, "g@t.local");
    expect((await req("GET", "/api/users", c)).statusCode).toBe(403);
    expect((await req("POST", "/api/users", c, {})).statusCode).toBe(403);
    expect((await req("DELETE", `/api/users/${adminId}`, c)).statusCode).toBe(403);
  });
});

describe("POST /api/users", () => {
  it("cria usuário (sem expor senha) que consegue logar", async () => {
    const res = await req("POST", "/api/users", admin, {
      name: "Maria Silva",
      email: "  Maria@T.Local ",
      password: "SenhaMaria#1",
      groupId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.any(String),
      name: "Maria Silva",
      email: "maria@t.local",
      active: true,
      group: { id: groupId, name: "Garçons", isSystem: false },
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    expect(res.body).not.toMatch(/password|hash/i);
    expect((await signIn(app, "maria@t.local", "SenhaMaria#1")).statusCode).toBe(200);
  });

  it("e-mail duplicado (outra caixa) -> 409 EMAIL_IN_USE", async () => {
    const res = await req("POST", "/api/users", admin, {
      name: "Outro",
      email: ADMIN.email.toUpperCase(),
      password: "SenhaOutro#1",
      groupId,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("EMAIL_IN_USE");
  });

  it("validação: senha curta, e-mail inválido e grupo inexistente -> 400", async () => {
    const bad = await req("POST", "/api/users", admin, { name: "X", email: "x", password: "123", groupId });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe("VALIDATION_ERROR");
    const noGroup = await req("POST", "/api/users", admin, {
      name: "Sem Grupo",
      email: "sg@t.local",
      password: "SenhaBoa#123",
      groupId: "nao-existe",
    });
    expect(noGroup.statusCode).toBe(400);
    expect(noGroup.json().error).toMatchObject({ code: "VALIDATION_ERROR", details: [{ path: "groupId" }] });
    expect(await prisma.user.count({ where: { email: "sg@t.local" } })).toBe(0);
  });
});

describe("GET /api/users", () => {
  it("pagina 20 por padrão e ordena por nome", async () => {
    for (let i = 0; i < 22; i++) await createTestUser({ email: `u${String(i).padStart(2, "0")}@t.local`, name: `Usuario ${String(i).padStart(2, "0")}` });
    const res = await req("GET", "/api/users", admin);
    expect(res.statusCode).toBe(200);
    const { data, meta } = res.json();
    expect(meta).toEqual({ page: 1, pageSize: 20, total: 23, totalPages: 2 });
    expect(data).toHaveLength(20);
    expect(data[0].name).toBe("Admin Teste");
    const names = data.map((u: { name: string }) => u.name);
    expect(names).toEqual([...names].sort((a: string, b: string) => a.localeCompare(b)));
    expect(res.body).not.toMatch(/password|hash/i);
    const p2 = await req("GET", "/api/users?page=2", admin);
    expect(p2.json().data).toHaveLength(3);
  });

  it("busca por nome ou e-mail sem diferenciar maiúsculas e filtra por grupo", async () => {
    await createUser();
    await createTestUser({ email: "joao@cozinha.local", name: "João" });
    const byName = await req("GET", "/api/users?search=MARIA", admin);
    expect(byName.json().data.map((u: { email: string }) => u.email)).toEqual(["maria@t.local"]);
    const byEmail = await req("GET", "/api/users?search=cozinha", admin);
    expect(byEmail.json().data.map((u: { email: string }) => u.email)).toEqual(["joao@cozinha.local"]);
    // curingas do LIKE são texto: "_" não casa qualquer caractere, "%" não casa tudo
    expect((await req("GET", "/api/users?search=%25", admin)).json().meta.total).toBe(0);
    expect((await req("GET", "/api/users?search=jo_o", admin)).json().meta.total).toBe(0);
    const byGroup = await req("GET", `/api/users?groupId=${groupId}`, admin);
    expect(byGroup.json().meta.total).toBe(1);
    expect(byGroup.json().data[0].email).toBe("maria@t.local");
  });

  it("GET /api/users/:id -> 200 / 404", async () => {
    const u = await createUser();
    expect((await req("GET", `/api/users/${u.id}`, admin)).json()).toMatchObject({ id: u.id, email: "maria@t.local" });
    expect((await req("GET", "/api/users/nao-existe", admin)).statusCode).toBe(404);
  });
});

describe("PATCH /api/users/:id", () => {
  it("atualiza nome, e-mail e grupo", async () => {
    const u = await createUser();
    const res = await req("PATCH", `/api/users/${u.id}`, admin, { name: "Maria S.", email: "ms@t.local", groupId: adminGroupId });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ name: "Maria S.", email: "ms@t.local", group: { id: adminGroupId, isSystem: true } });
    expect((await signIn(app, "ms@t.local", "SenhaMaria#1")).statusCode).toBe(200);
  });

  it("e-mail de outro usuário -> 409 EMAIL_IN_USE; grupo inexistente -> 400; 404", async () => {
    const u = await createUser();
    const dup = await req("PATCH", `/api/users/${u.id}`, admin, { email: ADMIN.email });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().error.code).toBe("EMAIL_IN_USE");
    expect((await req("PATCH", `/api/users/${u.id}`, admin, { email: "maria@t.local" })).statusCode).toBe(200);
    expect((await req("PATCH", `/api/users/${u.id}`, admin, { groupId: "nao-existe" })).statusCode).toBe(400);
    expect((await req("PATCH", "/api/users/nao-existe", admin, { name: "Xx" })).statusCode).toBe(404);
  });

  it("desativar derruba as sessões; reativar permite logar de novo", async () => {
    const u = await createUser();
    const c = await loginAs(app, "maria@t.local", "SenhaMaria#1");
    const off = await req("PATCH", `/api/users/${u.id}`, admin, { active: false });
    expect(off.json().active).toBe(false);
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
    expect((await req("GET", "/api/me", c)).statusCode).toBe(401);
    await req("PATCH", `/api/users/${u.id}`, admin, { active: true });
    expect((await signIn(app, "maria@t.local", "SenhaMaria#1")).statusCode).toBe(200);
  });
});

describe("login de usuário inativo", () => {
  it("senha certa -> 403 USER_INACTIVE sem cookie; senha errada continua 401", async () => {
    await createTestUser({ email: "off@t.local", active: false });
    const ok = await signIn(app, "off@t.local", TEST_PASSWORD);
    expect(ok.statusCode).toBe(403);
    expect(ok.json()).toMatchObject({ code: "USER_INACTIVE", message: expect.stringMatching(/inativo/i) });
    expect(ok.headers["set-cookie"]).toBeUndefined();
    expect(await prisma.session.count({ where: { user: { email: "off@t.local" } } })).toBe(0);
    expect((await signIn(app, "off@t.local", "senha-errada-1")).statusCode).toBe(401);
  });
});

describe("PATCH /api/users/:id/password", () => {
  it("define nova senha e derruba as sessões do usuário", async () => {
    const u = await createUser();
    const c = await loginAs(app, "maria@t.local", "SenhaMaria#1");
    const res = await req("PATCH", `/api/users/${u.id}/password`, admin, { password: "NovaSenha#2" });
    expect(res.statusCode).toBe(204);
    expect((await req("GET", "/api/me", c)).statusCode).toBe(401);
    expect((await signIn(app, "maria@t.local", "SenhaMaria#1")).statusCode).toBe(401);
    expect((await signIn(app, "maria@t.local", "NovaSenha#2")).statusCode).toBe(200);
  });

  it("senha curta -> 400; usuário inexistente -> 404", async () => {
    const u = await createUser();
    expect((await req("PATCH", `/api/users/${u.id}/password`, admin, { password: "123" })).statusCode).toBe(400);
    expect((await req("PATCH", "/api/users/nao-existe/password", admin, { password: "NovaSenha#2" })).statusCode).toBe(404);
  });
});

describe("DELETE /api/users/:id", () => {
  it("remove usuário e sessões", async () => {
    const u = await createUser();
    const c = await loginAs(app, "maria@t.local", "SenhaMaria#1");
    expect((await req("DELETE", `/api/users/${u.id}`, admin)).statusCode).toBe(204);
    expect(await prisma.user.count({ where: { id: u.id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
    expect((await req("GET", "/api/me", c)).statusCode).toBe(401);
    expect((await req("DELETE", `/api/users/${u.id}`, admin)).statusCode).toBe(404);
  });
});

describe("proteções", () => {
  it("não pode excluir a si mesmo -> 409 CANNOT_DELETE_SELF", async () => {
    const res = await req("DELETE", `/api/users/${adminId}`, admin);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("CANNOT_DELETE_SELF");
  });

  it("não pode desativar a si mesmo -> 409 CANNOT_DEACTIVATE_SELF", async () => {
    const res = await req("PATCH", `/api/users/${adminId}`, admin, { active: false });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("CANNOT_DEACTIVATE_SELF");
  });

  it("admin não pode tirar a si mesmo do grupo Administrador -> 409 CANNOT_LEAVE_ADMIN_GROUP", async () => {
    await createTestUser({ email: "admin2@t.local", groupKey: "ADMIN" });
    const res = await req("PATCH", `/api/users/${adminId}`, admin, { groupId });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("CANNOT_LEAVE_ADMIN_GROUP");
    expect((await req("PATCH", `/api/users/${adminId}`, admin, { groupId: adminGroupId, name: "Chefe" })).statusCode).toBe(200);
  });

  it("só administrador mexe em administrador: permissões de usuários sem ser admin -> 403", async () => {
    await createTestUser({ email: "rh@t.local", groupKey: "RH", permissions: ["usuarios.ver", "usuarios.criar", "usuarios.editar", "usuarios.excluir"] });
    const rhId = (await prisma.user.findUniqueOrThrow({ where: { email: "rh@t.local" } })).id;
    const rh = await loginAs(app, "rh@t.local");
    const attempts: [("PATCH" | "POST" | "DELETE"), string, object | undefined][] = [
      ["PATCH", `/api/users/${rhId}`, { groupId: adminGroupId }], // promover a si mesmo
      ["POST", "/api/users", { name: "Novo Admin", email: "na@t.local", password: "SenhaBoa#123", groupId: adminGroupId }],
      ["PATCH", `/api/users/${adminId}/password`, { password: "Tomada#1234" }],
      ["PATCH", `/api/users/${adminId}`, { name: "Trocado" }],
      ["PATCH", `/api/users/${adminId}`, { active: false }],
      ["DELETE", `/api/users/${adminId}`, undefined],
    ];
    for (const [method, url, body] of attempts) {
      const res = await req(method, url, rh, body);
      expect(res.statusCode, `${method} ${url}`).toBe(403);
      expect(res.json().error.code).toBe("FORBIDDEN");
    }
    expect((await signIn(app, ADMIN.email, ADMIN.password)).statusCode).toBe(200);
    // regra do usuário: usuários são só para o grupo Administrador, mesmo com as permissões usuarios.*
    expect((await req("GET", "/api/users", rh)).statusCode).toBe(403);
    const u = await req("POST", "/api/users", rh, { name: "Comum", email: "comum@t.local", password: "SenhaBoa#123", groupId });
    expect(u.statusCode).toBe(403);
  });

  it("dois admins se excluindo ao mesmo tempo: sistema nunca fica sem admin (LAST_ADMIN)", async () => {
    const deps = { prisma, auth: app.auth };
    // direto no serviço: no HTTP o 2º request perde a sessão antes e não há corrida real.
    // Várias rodadas: a 1ª costuma serializar por aquecimento.
    for (let round = 0; round < 5; round++) {
      await prisma.user.deleteMany({ where: { email: "admin2@t.local" } });
      await prisma.user.update({ where: { id: adminId }, data: { active: true, roleId: adminGroupId } });
      const otherId = await createTestUser({ email: "admin2@t.local", groupKey: "ADMIN" });
      const results = await Promise.allSettled([
        deleteUser(deps, { id: adminId, isAdmin: true }, otherId),
        updateUser(deps, { id: otherId, isAdmin: true }, adminId, { active: false }),
      ]);
      const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
      expect(rejected, `rodada ${round}`).toHaveLength(1);
      expect(rejected[0]!.reason).toMatchObject({ statusCode: 409, code: "LAST_ADMIN" });
      expect(await prisma.user.count({ where: { active: true, role: { key: "ADMIN" } } })).toBe(1);
    }
  });

  it("com outro admin ativo, remover um admin é permitido", async () => {
    const other = await createTestUser({ email: "admin2@t.local", groupKey: "ADMIN" });
    expect((await req("DELETE", `/api/users/${other}`, admin)).statusCode).toBe(204);
  });

  it("admin inativo não conta como administrador (pode ser excluído sem LAST_ADMIN)", async () => {
    const off = await createTestUser({ email: "admin2@t.local", groupKey: "ADMIN", active: false });
    expect((await req("DELETE", `/api/users/${off}`, admin)).statusCode).toBe(204);
  });

  it("senha padrão dos usuários de teste não vaza em nenhuma resposta", async () => {
    await createTestUser({ email: "x@t.local" });
    const res = await req("GET", "/api/users?pageSize=100", admin);
    expect(res.body).not.toContain(TEST_PASSWORD);
  });
});
