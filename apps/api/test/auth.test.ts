import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { ALL_PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, makeApp, resetDb, signIn, testEnv, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

describe("seed", () => {
  it("é idempotente e não troca a senha existente", async () => {
    const before = await prisma.account.findFirstOrThrow({ where: { providerId: "credential" } });
    await seedDatabase(prisma, { ...ADMIN, password: "OutraSenha#999" });

    expect(await prisma.user.count({ where: { email: ADMIN.email } })).toBe(1);
    expect(await prisma.role.count({ where: { key: "ADMIN" } })).toBe(1);
    expect(await prisma.permission.count()).toBe(ALL_PERMISSIONS.length);
    expect(await prisma.rolePermission.count()).toBe(ALL_PERMISSIONS.length);
    const after = await prisma.account.findFirstOrThrow({ where: { providerId: "credential" } });
    expect(after.password).toBe(before.password);
  });

  it("salva e-mail em minúsculas e vincula role ADMIN", async () => {
    await resetDb();
    await seedDatabase(prisma, { ...ADMIN, email: "  Chefe@Teste.Local " });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "chefe@teste.local" }, include: { role: true } });
    expect(user.role?.key).toBe("ADMIN");
  });
});

describe("POST /api/auth/sign-in/email", () => {
  it("login ok -> 200 com cookie de sessão httpOnly", async () => {
    const res = await signIn(app, ADMIN.email, ADMIN.password);
    expect(res.statusCode).toBe(200);
    expect(res.json().user).toMatchObject({ email: ADMIN.email, name: ADMIN.name });
    const cookies = ([] as string[]).concat(res.headers["set-cookie"] as string[] | string);
    const session = cookies.find((c) => c.includes("session_token="));
    expect(session).toBeDefined();
    expect(session).toMatch(/HttpOnly/i);
  });

  it("aceita e-mail com maiúsculas", async () => {
    const res = await signIn(app, ADMIN.email.toUpperCase(), ADMIN.password);
    expect(res.statusCode).toBe(200);
  });

  it("senha errada -> 401 sem cookie", async () => {
    const res = await signIn(app, ADMIN.email, "senha-errada-123");
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(res.headers["set-cookie"]).toBeUndefined();
  });

  it("e-mail inexistente -> 401", async () => {
    const res = await signIn(app, "ninguem@teste.local", ADMIN.password);
    expect(res.statusCode).toBe(401);
  });

  it("rate limit: 6a tentativa no minuto -> 429 RATE_LIMITED", async () => {
    for (let i = 0; i < 5; i++) await signIn(app, ADMIN.email, "senha-errada-123");
    const res = await signIn(app, ADMIN.email, "senha-errada-123");
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("RATE_LIMITED");
  });
});

describe("cadastro público", () => {
  it("POST /api/auth/sign-up/email é bloqueado e não cria usuário", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-up/email",
      headers: { origin: testEnv().WEB_URL, "content-type": "application/json" },
      payload: { name: "Intruso", email: "intruso@teste.local", password: "SenhaForte#123" },
    });
    expect(res.statusCode).toBeGreaterThanOrEqual(400);
    expect(await prisma.user.count({ where: { email: "intruso@teste.local" } })).toBe(0);
  });
});
