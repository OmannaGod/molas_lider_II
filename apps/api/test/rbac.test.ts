import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { hashPassword } from "better-auth/crypto";
import { ALL_PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, cookieHeader, makeApp, resetDb, signIn, testPrisma as prisma } from "./helpers";

const PASSWORD = "SenhaForte#123";

async function createUser(email: string, roleKey: string | null) {
  let roleId: string | null = null;
  if (roleKey) {
    const role = await prisma.role.upsert({ where: { key: roleKey }, update: {}, create: { key: roleKey, name: roleKey } });
    roleId = role.id;
  }
  const id = randomUUID();
  await prisma.user.create({ data: { id, name: email, email, emailVerified: true, roleId } });
  await prisma.account.create({
    data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(PASSWORD) },
  });
}

async function loginCookie(app: FastifyInstance, email: string, password: string) {
  const res = await signIn(app, email, password);
  expect(res.statusCode).toBe(200);
  return cookieHeader(res);
}

let app: FastifyInstance;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  await createUser("semperm@teste.local", "SEM_PERMISSAO");
  await createUser("semrole@teste.local", null);
  app = await makeApp();
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

describe("GET /api/me", () => {
  it("sem sessão -> 401 UNAUTHORIZED no formato padrão", async () => {
    const res = await app.inject({ method: "GET", url: "/api/me" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: { code: "UNAUTHORIZED", message: expect.any(String) } });
  });

  it("cookie inválido -> 401", async () => {
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie: "better-auth.session_token=lixo" } });
    expect(res.statusCode).toBe(401);
  });

  it("admin -> user, role ADMIN e todas as permissões", async () => {
    const cookie = await loginCookie(app, ADMIN.email, ADMIN.password);
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.user).toEqual({ id: expect.any(String), name: ADMIN.name, email: ADMIN.email });
    expect(body.role).toEqual({ key: "ADMIN", name: "Administrador" });
    expect(body.group).toEqual({ id: expect.any(String), name: "Administrador", isSystem: true });
    expect(body.isAdmin).toBe(true);
    expect([...body.permissions].sort()).toEqual([...ALL_PERMISSIONS].sort());
  });

  it("admin recebe permissões novas do catálogo mesmo sem vínculo no banco", async () => {
    await prisma.rolePermission.deleteMany({ where: { role: { key: "ADMIN" } } });
    const cookie = await loginCookie(app, ADMIN.email, ADMIN.password);
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie } });
    expect([...res.json().permissions].sort()).toEqual([...ALL_PERMISSIONS].sort());
  });

  it("usuário sem role -> group/role null e permissions []", async () => {
    const cookie = await loginCookie(app, "semrole@teste.local", PASSWORD);
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ group: null, role: null, permissions: [], isAdmin: false });
  });

  it("usuário desativado com sessão aberta -> 401", async () => {
    const cookie = await loginCookie(app, "semrole@teste.local", PASSWORD);
    await prisma.user.update({ where: { email: "semrole@teste.local" }, data: { active: false } });
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie } });
    expect(res.statusCode).toBe(401);
  });

  it("após sign-out a sessão deixa de valer", async () => {
    const cookie = await loginCookie(app, ADMIN.email, ADMIN.password);
    const out = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: { cookie, origin: "http://localhost:5173", "content-type": "application/json" },
      payload: {},
    });
    expect(out.statusCode).toBe(200);
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie } });
    expect(res.statusCode).toBe(401);
  });
});

describe("GET /api/admin/ping (usuarios.ver)", () => {
  it("sem sessão -> 401", async () => {
    const res = await app.inject({ method: "GET", url: "/api/admin/ping" });
    expect(res.statusCode).toBe(401);
  });

  it("role sem a permissão -> 403 FORBIDDEN", async () => {
    const cookie = await loginCookie(app, "semperm@teste.local", PASSWORD);
    const res = await app.inject({ method: "GET", url: "/api/admin/ping", headers: { cookie } });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toEqual({ error: { code: "FORBIDDEN", message: expect.any(String) } });
  });

  it("usuário sem role -> 403", async () => {
    const cookie = await loginCookie(app, "semrole@teste.local", PASSWORD);
    const res = await app.inject({ method: "GET", url: "/api/admin/ping", headers: { cookie } });
    expect(res.statusCode).toBe(403);
  });

  it("admin -> 200", async () => {
    const cookie = await loginCookie(app, ADMIN.email, ADMIN.password);
    const res = await app.inject({ method: "GET", url: "/api/admin/ping", headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ pong: true });
  });
});
