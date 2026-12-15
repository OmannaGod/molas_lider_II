import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { seedDatabase } from "../src/modules/rbac/seed";
import { parseEnv } from "../src/config/env";
import { reserveLogin } from "../src/modules/auth/login-guard";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, signIn, testEnv, testPrisma as prisma } from "./helpers";

let app: FastifyInstance;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

const fromIp = (email: string, password: string, ip: string) =>
  app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    remoteAddress: ip,
    headers: { origin: testEnv().WEB_URL, "content-type": "application/json" },
    payload: { email, password },
  });

async function fail(times: number, email: string, ipPrefix = "10.0.0.") {
  // IP diferente a cada tentativa: isola o bloqueio por CONTA do limite por IP / IP+e-mail
  for (let i = 0; i < times; i++) await fromIp(email, "senha-errada-123", `${ipPrefix}${i + 1}`);
}

describe("bloqueio por conta (persistido no Postgres)", () => {
  it("5 falhas seguidas bloqueiam o e-mail por 15 min, mesmo trocando de IP e com a senha certa", async () => {
    await fail(5, ADMIN.email);
    const res = await fromIp(ADMIN.email, ADMIN.password, "10.9.9.9");
    expect(res.statusCode).toBe(429);
    expect(res.json()).toEqual({ error: { code: "RATE_LIMITED", message: "Muitas tentativas. Tente novamente em 15 minutos." } });
    const retry = Number(res.headers["retry-after"]);
    expect(retry).toBeGreaterThan(14 * 60);
    expect(retry).toBeLessThanOrEqual(15 * 60);
    const lock = await prisma.loginLock.findUniqueOrThrow({ where: { email: ADMIN.email } });
    expect(lock.lockedUntil!.getTime()).toBeGreaterThan(Date.now() + 14 * 60_000);
  });

  it("5 falhas do MESMO IP: a 6ª recebe a mensagem do bloqueio (em minutos, português)", async () => {
    for (let i = 0; i < 5; i++) await fromIp(ADMIN.email, "senha-errada-123", "10.4.4.4");
    const res = await fromIp(ADMIN.email, "senha-errada-123", "10.4.4.4");
    expect(res.statusCode).toBe(429);
    expect(res.json().error.message).toBe("Muitas tentativas. Tente novamente em 15 minutos.");
  });

  it("mensagem genérica: e-mail inexistente bloqueia igual (não revela se existe)", async () => {
    await fail(5, "ninguem@t.local");
    const res = await fromIp("ninguem@t.local", "qualquer-senha-1", "10.9.9.9");
    expect(res.statusCode).toBe(429);
    expect(res.json().error.message).toBe("Muitas tentativas. Tente novamente em 15 minutos.");
  });

  it("sobrevive a restart da API (estado no banco)", async () => {
    await fail(5, ADMIN.email);
    await app.close();
    app = await makeApp();
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.9.9.9")).statusCode).toBe(429);
  });

  it("login certo antes do limite zera as falhas", async () => {
    await fail(4, ADMIN.email);
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.8.0.1")).statusCode).toBe(200);
    await fail(4, ADMIN.email, "10.7.0.");
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.8.0.2")).statusCode).toBe(200);
  });

  it("bloqueio progressivo: 15 min, depois 30 min", async () => {
    await fail(5, ADMIN.email);
    // simula o fim do 1º bloqueio
    await prisma.loginLock.update({ where: { email: ADMIN.email }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    await fail(5, ADMIN.email, "10.6.0.");
    const res = await fromIp(ADMIN.email, ADMIN.password, "10.9.9.9");
    expect(res.json().error.message).toBe("Muitas tentativas. Tente novamente em 30 minutos.");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(29 * 60);
  });

  it("após o bloqueio expirar, login certo funciona e zera tudo", async () => {
    await fail(5, ADMIN.email);
    await prisma.loginLock.update({ where: { email: ADMIN.email }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.9.9.9")).statusCode).toBe(200);
    expect(await prisma.loginLock.count({ where: { email: ADMIN.email } })).toBe(0);
  });

  it("admin trocando a senha do usuário desbloqueia a conta", async () => {
    const id = await createTestUser({ email: "maria@t.local" });
    await fail(5, "maria@t.local");
    const admin = await loginAs(app, ADMIN.email, ADMIN.password);
    expect((await call(app, "PATCH", `/api/users/${id}/password`, admin, { password: "NovaSenha#9" })).statusCode).toBe(204);
    expect((await fromIp("maria@t.local", "NovaSenha#9", "10.9.9.8")).statusCode).toBe(200);
  });

  it("script de recuperação desbloqueia a conta (inclusive do admin), com e-mail em qualquer caixa", async () => {
    await fail(5, ADMIN.email);
    const { unlockLogin } = await import("../prisma/unlock-login-lib");
    expect(await unlockLogin(prisma, `  ${ADMIN.email.toUpperCase()} `)).toEqual({ email: ADMIN.email, removed: 1 });
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.9.9.7")).statusCode).toBe(200);
    expect(await unlockLogin(prisma, "ninguem@t.local")).toEqual({ email: "ninguem@t.local", removed: 0 });
  });

  it("usuário inativo com senha certa não conta como falha", async () => {
    await createTestUser({ email: "off@t.local", active: false });
    for (let i = 0; i < 6; i++) await fromIp("off@t.local", "SenhaForte#123", `10.5.0.${i + 1}`);
    expect(await prisma.loginLock.count({ where: { email: "off@t.local", lockedUntil: { not: null } } })).toBe(0);
  });
});

describe("rajada concorrente (achado da revisão)", () => {
  it("bloqueio aplicado entre a checagem e a reserva (leitura desatualizada) não deixa testar a senha", async () => {
    // Corrida real da rajada: a requisição lê o login_lock ANTES de outra aplicar o bloqueio (que zera `failures`)
    // e só depois reserva. Simula a leitura desatualizada devolvendo null na checagem prévia.
    await prisma.loginLock.create({ data: { email: ADMIN.email, failures: 0, lockCount: 1, lockedUntil: new Date(Date.now() + 15 * 60_000) } });
    const stale = new Proxy(prisma, {
      get(target, prop, receiver) {
        if (prop !== "loginLock") return Reflect.get(target, prop, receiver);
        const delegate = target.loginLock;
        return new Proxy(delegate, {
          get(d, p2, r2) {
            if (p2 === "findUnique") return async () => null;
            return Reflect.get(d, p2, r2);
          },
        });
      },
    });
    const cfg = testEnv();
    const log = { warn() {}, info() {}, error() {} } as unknown as Parameters<typeof reserveLogin>[2];
    await expect(reserveLogin(stale as typeof prisma, cfg, log, "10.40.0.1", ADMIN.email)).rejects.toMatchObject({ statusCode: 429 });
    // e a tentativa barrada não acumula falha para depois do bloqueio
    expect((await prisma.loginLock.findUniqueOrThrow({ where: { email: ADMIN.email } })).failures).toBe(0);
  });

  it("10 tentativas em paralelo no mesmo e-mail: no máximo 5 chegam a testar a senha", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) => fromIp(ADMIN.email, "senha-errada-123", `10.20.0.${i + 1}`)),
    );
    const tested = results.filter((r) => r.statusCode === 401).length;
    expect(tested).toBeLessThanOrEqual(5);
    expect(results.filter((r) => r.statusCode === 429).length).toBeGreaterThanOrEqual(5);
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.20.1.1")).statusCode).toBe(429);
  });

  it("30 tentativas em paralelo do mesmo IP: no máximo 20 passam pelo limite por IP", async () => {
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, i) => fromIp(`burst${i}@t.local`, "senha-errada-123", "10.30.0.1")),
    );
    expect(results.filter((r) => r.statusCode !== 429).length).toBeLessThanOrEqual(20);
  });
});

describe("limite por IP", () => {
  it("20 tentativas em 15 min no mesmo IP -> 429, mesmo variando o e-mail", async () => {
    for (let i = 0; i < 20; i++) {
      const res = await fromIp(`u${i}@t.local`, "senha-errada-123", "10.1.1.1");
      expect(res.statusCode, `tentativa ${i + 1}`).toBe(401);
    }
    const res = await fromIp(ADMIN.email, ADMIN.password, "10.1.1.1");
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe("RATE_LIMITED");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    expect((await fromIp(ADMIN.email, ADMIN.password, "10.1.1.2")).statusCode).toBe(200);
  });
});

describe("configuração e CORS", () => {
  it("limites vêm do .env com defaults seguros", () => {
    const env = parseEnv({ ...process.env, LOGIN_ACCOUNT_MAX_FAILURES: undefined, LOGIN_IP_MAX_ATTEMPTS: undefined });
    expect(env).toMatchObject({
      LOGIN_IP_MAX_ATTEMPTS: 20,
      LOGIN_IP_WINDOW_MINUTES: 15,
      LOGIN_ACCOUNT_MAX_FAILURES: 5,
      LOGIN_LOCK_BASE_MINUTES: 15,
      LOGIN_LOCK_MAX_MINUTES: 1440,
    });
    expect(() => parseEnv({ ...process.env, LOGIN_ACCOUNT_MAX_FAILURES: "0" })).toThrow(/LOGIN_ACCOUNT_MAX_FAILURES/);
  });

  it("Retry-After é exposto ao front via CORS", async () => {
    await fail(5, ADMIN.email);
    const res = await fromIp(ADMIN.email, ADMIN.password, "10.9.9.9");
    expect(String(res.headers["access-control-expose-headers"]).toLowerCase()).toContain("retry-after");
  });

  it("senha nunca é gravada nas tentativas", async () => {
    await signIn(app, ADMIN.email, "senha-errada-123");
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>('SELECT id::text, ip, email, success, "createdAt" FROM "login_attempt"');
    expect(JSON.stringify(rows)).not.toContain("senha-errada-123");
  });
});
