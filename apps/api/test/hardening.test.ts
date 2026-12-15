import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { parseEnv } from "../src/config/env";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, cookieHeader, makeApp, resetDb, signIn, testEnv, testPrisma as prisma } from "./helpers";

const ORIGIN = testEnv().WEB_URL;
let app: FastifyInstance;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
});
afterEach(() => app?.close());
afterAll(() => prisma.$disconnect());

function login(a: FastifyInstance, email: string, password: string, extra: Record<string, string> = {}) {
  return a.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    headers: { origin: ORIGIN, "content-type": "application/json", ...extra },
    payload: { email, password },
  });
}

describe("rate limit do sign-in", () => {
  it("produção sem TRUST_PROXY: X-Forwarded-For forjado não burla o limite", async () => {
    app = await buildApp({ env: testEnv({ NODE_ENV: "production" }), prisma });
    await app.ready();
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await login(app, ADMIN.email, "senha-errada-123", { "x-forwarded-for": `7.7.7.${i}` });
      codes.push(res.statusCode);
    }
    expect(codes.at(-1)).toBe(429);
  });

  it("TRUST_PROXY=1: só o IP anexado pelo proxy conta, prefixo forjado não burla", async () => {
    app = await buildApp({ env: testEnv({ NODE_ENV: "production", TRUST_PROXY: "1" }), prisma });
    await app.ready();
    let last = 0;
    for (let i = 0; i < 6; i++) {
      const res = await login(app, ADMIN.email, "senha-errada-123", { "x-forwarded-for": `7.7.7.${i}, 5.5.5.5` });
      last = res.statusCode;
    }
    expect(last).toBe(429);
  });

  it("limite é por IP + e-mail: outro usuário no mesmo IP ainda consegue logar", async () => {
    app = await makeApp();
    for (let i = 0; i < 5; i++) await login(app, "alguem@teste.local", "senha-errada-123");
    const blocked = await login(app, "alguem@teste.local", "senha-errada-123");
    expect(blocked.statusCode).toBe(429);
    const other = await login(app, ADMIN.email, ADMIN.password);
    expect(other.statusCode).toBe(200);
  });

  it("variações de caixa/espaço do mesmo e-mail contam juntas", async () => {
    app = await makeApp();
    for (let i = 0; i < 5; i++) await login(app, i % 2 ? "X@Teste.local " : "x@teste.local", "senha-errada-123");
    expect((await login(app, "x@teste.local", "senha-errada-123")).statusCode).toBe(429);
  });
});

describe("parseEnv TRUST_PROXY", () => {
  const base = { ...process.env };
  it("default false; aceita true, número de hops e lista de IPs", () => {
    expect(parseEnv({ ...base, TRUST_PROXY: undefined }).TRUST_PROXY).toBe(false);
    expect(parseEnv({ ...base, TRUST_PROXY: "true" }).TRUST_PROXY).toBe(true);
    expect(parseEnv({ ...base, TRUST_PROXY: "1" }).TRUST_PROXY).toBe(1);
    expect(parseEnv({ ...base, TRUST_PROXY: "10.0.0.1, 10.0.0.0/8" }).TRUST_PROXY).toEqual(["10.0.0.1", "10.0.0.0/8"]);
  });
});

describe("ponte /api/auth", () => {
  it("rota inexistente em /api/auth/* -> 404 no formato padrão", async () => {
    app = await makeApp();
    const cookie = cookieHeader(await signIn(app, ADMIN.email, ADMIN.password));
    const res = await app.inject({ method: "GET", url: "/api/auth/nao-existe", headers: { cookie } });
    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ error: { code: "NOT_FOUND", message: expect.any(String) } });
  });

  it("login com e-mail com espaços e maiúsculas funciona", async () => {
    app = await makeApp();
    const res = await login(app, `  ${ADMIN.email.toUpperCase()} `, ADMIN.password);
    expect(res.statusCode).toBe(200);
  });
});

describe("proteção de origem (CSRF) ativa também em teste", () => {
  it("origem estranha com cookie válido -> 403", async () => {
    app = await makeApp();
    const cookie = cookieHeader(await signIn(app, ADMIN.email, ADMIN.password));
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: { cookie, origin: "http://evil.test", "content-type": "application/json" },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
    // logout forçado por outro site não aconteceu: sessão continua valendo
    expect((await app.inject({ method: "GET", url: "/api/me", headers: { cookie } })).statusCode).toBe(200);
  });

  it("sem Origin com cookie válido -> 403", async () => {
    app = await makeApp();
    const cookie = cookieHeader(await signIn(app, ADMIN.email, ADMIN.password));
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: { cookie, "content-type": "application/json" },
      payload: {},
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("renovação de sessão", () => {
  it("GET /api/me renova o cookie quando a sessão passou do updateAge", async () => {
    app = await makeApp();
    const cookie = cookieHeader(await signIn(app, ADMIN.email, ADMIN.password));
    // simula sessão criada há 2 dias (updateAge = 1 dia, expiresIn = 7 dias)
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() + 5 * 24 * 3600 * 1000) } });
    const res = await app.inject({ method: "GET", url: "/api/me", headers: { cookie } });
    expect(res.statusCode).toBe(200);
    const setCookie = ([] as string[]).concat((res.headers["set-cookie"] as string[] | string | undefined) ?? []);
    expect(setCookie.some((c) => c.includes("session_token="))).toBe(true);
  });
});

describe("produção atrás do Traefik (https)", () => {
  it("NODE_ENV=production: cookie de sessão Secure/__Secure-, HttpOnly, SameSite=Lax e a sessão funciona", async () => {
    app = await buildApp({ env: testEnv({ NODE_ENV: "production", TRUST_PROXY: "1" }), prisma });
    await app.ready();
    const res = await login(app, ADMIN.email, ADMIN.password, { "x-forwarded-for": "8.8.8.8" });
    expect(res.statusCode).toBe(200);
    const setCookie = ([] as string[]).concat(res.headers["set-cookie"] as string[] | string);
    const session = setCookie.find((c) => c.includes("session_token="))!;
    expect(session).toMatch(/^__Secure-/);
    expect(session).toMatch(/; Secure/i);
    expect(session).toMatch(/; HttpOnly/i);
    expect(session).toMatch(/; SameSite=Lax/i);
    const me = await app.inject({ method: "GET", url: "/api/me", headers: { cookie: cookieHeader(res) } });
    expect(me.statusCode).toBe(200);
  });
});
