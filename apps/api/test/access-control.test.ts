import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, call, createTestUser, loginAs, makeApp, resetDb, testEnv, testPrisma as prisma } from "./helpers";

/** Única rota pública (regra do usuário). */
const PUBLIC = new Set(["POST /api/auth/sign-in/email"]);
/** Só autenticação, sem permissão (exceções explícitas). */
const AUTH_ONLY = new Set(["GET /api/me", "POST /api/auth/sign-out", "GET /api/auth/get-session"]);

let app: FastifyInstance;

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
  app = await makeApp();
});
afterEach(() => app.close());
afterAll(() => prisma.$disconnect());

const apiRoutes = () =>
  app.routeAccessList.filter((r) => r.url.startsWith("/api") && r.method !== "HEAD" && r.method !== "OPTIONS");

describe("inventário de rotas /api", () => {
  it("toda rota declara acesso; público só o login; só-autenticação só nas exceções; o resto exige permissão", () => {
    const routes = apiRoutes();
    expect(routes.length).toBeGreaterThan(15);
    for (const r of routes) {
      const key = `${r.method} ${r.url}`;
      const a = r.access;
      expect(a, key).toBeDefined();
      if ("public" in a!) expect(PUBLIC.has(key), `${key} não pode ser pública`).toBe(true);
      else if ("authenticated" in a!) expect(AUTH_ONLY.has(key), `${key} precisa declarar permissão`).toBe(true);
      else if ("denied" in a!) expect(r.url).toBe("/api/auth/*");
      else expect(a!.permissions.length > 0 || a!.adminOnly === true, `${key} sem permissão declarada`).toBe(true);
    }
    expect(routes.filter((r) => "public" in r.access!).map((r) => `${r.method} ${r.url}`)).toEqual([...PUBLIC]);
  });

  it("toda rota (fora o login) responde 401 sem cookie", async () => {
    for (const r of apiRoutes()) {
      const key = `${r.method} ${r.url}`;
      if (PUBLIC.has(key)) continue;
      const url = r.url.replace(/:[^/]+/g, "x").replace("*", "qualquer");
      const res = await app.inject({
        method: r.method as "GET",
        url,
        ...(["POST", "PATCH", "PUT"].includes(r.method) ? { payload: {}, headers: { "content-type": "application/json" } } : {}),
      });
      expect(res.statusCode, key).toBe(401);
      expect(res.json().error.code, key).toBe("UNAUTHORIZED");
    }
  });

  it("registrar QUALQUER rota (com ou sem /api) sem declarar acesso derruba o boot", async () => {
    const other = await buildApp({ env: testEnv(), prisma });
    expect(() => other.get("/api/sem-acesso", async () => ({ ok: true }))).toThrow(/access/);
    expect(() => other.get("/fora-da-api", async () => ({ ok: true }))).toThrow(/access/);
    await other.close();
  });

  it("nenhuma rota registrada (mesmo fora de /api) é pública, exceto o login", () => {
    const publics = app.routeAccessList
      .filter((r) => r.method !== "OPTIONS" && r.access && "public" in r.access)
      .map((r) => `${r.method} ${r.url}`);
    expect(publics).toEqual(["POST /api/auth/sign-in/email"]);
  });
});

describe("bypass por URL disfarçada (achado da revisão)", () => {
  it("caminho com percent-encoding, HEAD e URL absoluta continuam exigindo sessão", async () => {
    const attempts: [string, string][] = [
      ["GET", "/%61pi/health"],
      ["GET", "/%61pi/users"],
      ["GET", "/%61pi/groups"],
      ["GET", "/%61%70%69/me"],
      ["HEAD", "/%61pi/health"],
      ["POST", "/%61pi/groups"],
      ["GET", "http://localhost:3333/api/health"],
      ["GET", "http://localhost:3333/api/users"],
      ["GET", "/api%2Fusers"],
      ["GET", "/api/users%2F"],
      ["GET", "//api/users"],
      ["GET", "/api//users"],
      ["GET", "/API/users"],
      ["GET", "/Api/Users"],
      ["GET", "/api/./users"],
      ["GET", "/./api/users"],
      ["GET", "/api/x/../users"],
      ["GET", "/api/users/"],
      ["GET", "/api/users?page=1"],
      ["GET", "/api/users/?page=1"],
      ["GET", "/api/users#frag"],
      ["GET", "/nao-api/qualquer"],
    ];
    for (const [method, url] of attempts) {
      const res = await app.inject({
        method: method as "GET",
        url,
        ...(method === "POST" ? { payload: { name: "Hack" }, headers: { "content-type": "application/json" } } : {}),
      });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
    }
    expect(await prisma.role.count({ where: { name: "Hack" } })).toBe(0);
  });

  it("rota casada sempre aplica a regra declarada, qualquer que seja a forma da URL", async () => {
    await createTestUser({ email: "cx@t.local", groupKey: "CAIXA", permissions: ["clientes.ver"] });
    const cx = await loginAs(app, "cx@t.local");
    expect((await call(app, "GET", "/%61pi/users", cx)).statusCode).toBe(403);
  });
});

describe("comportamento", () => {
  it("rota /api inexistente: 401 sem sessão, 404 com sessão", async () => {
    expect((await call(app, "GET", "/api/nao-existe")).statusCode).toBe(401);
    const admin = await loginAs(app, ADMIN.email, ADMIN.password);
    const nf = await call(app, "GET", "/api/nao-existe", admin);
    expect(nf.statusCode).toBe(404);
    expect(nf.json()).toEqual({ error: { code: "NOT_FOUND", message: expect.any(String) } });
  });

  it("/api/health exige sessão e ser admin", async () => {
    expect((await call(app, "GET", "/api/health")).statusCode).toBe(401);
    await createTestUser({ email: "cx@t.local", groupKey: "CAIXA", permissions: ["clientes.ver"] });
    expect((await call(app, "GET", "/api/health", await loginAs(app, "cx@t.local"))).statusCode).toBe(403);
    const admin = await loginAs(app, ADMIN.email, ADMIN.password);
    expect((await call(app, "GET", "/api/health", admin)).statusCode).toBe(200);
  });

  it("demais endpoints do Better Auth ficam bloqueados (404) mesmo logado", async () => {
    const admin = await loginAs(app, ADMIN.email, ADMIN.password);
    for (const path of ["update-user", "change-password", "change-email", "list-sessions", "revoke-sessions"]) {
      const res = await app.inject({
        method: "POST",
        url: `/api/auth/${path}`,
        headers: { cookie: admin, origin: testEnv().WEB_URL, "content-type": "application/json" },
        payload: {},
      });
      expect(res.statusCode, path).toBe(404);
    }
  });

  it("get-session e sign-out funcionam com sessão", async () => {
    const admin = await loginAs(app, ADMIN.email, ADMIN.password);
    const s = await call(app, "GET", "/api/auth/get-session", admin);
    expect(s.statusCode).toBe(200);
    expect(s.json().user.email).toBe(ADMIN.email);
    const out = await app.inject({
      method: "POST",
      url: "/api/auth/sign-out",
      headers: { cookie: admin, origin: testEnv().WEB_URL, "content-type": "application/json" },
      payload: {},
    });
    expect(out.statusCode).toBe(200);
    expect((await call(app, "GET", "/api/me", admin)).statusCode).toBe(401);
  });

  it("preflight CORS continua respondendo sem sessão", async () => {
    const res = await app.inject({
      method: "OPTIONS",
      url: "/api/users",
      headers: { origin: testEnv().WEB_URL, "access-control-request-method": "POST" },
    });
    expect(res.statusCode).toBe(204);
  });
});
