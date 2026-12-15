import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { buildApp } from "../src/app";
import { AppError } from "../src/lib/errors";
import { parseEnv } from "../src/config/env";

/** rotas de teste do error handler: públicas de propósito (só existem neste arquivo) */
const PUBLIC_TEST_ROUTE = { config: { access: { public: true as const } } };

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function appWithRoutes(nodeEnv = "test") {
  const env = parseEnv({ ...process.env, NODE_ENV: nodeEnv });
  app = await buildApp({ env });
  app.get("/__test/app-error", PUBLIC_TEST_ROUTE, async () => {
    throw new AppError(409, "ORDER_LOCKED", "Pedido travado", { orderId: "1" });
  });
  app.get("/__test/boom", PUBLIC_TEST_ROUTE, async () => {
    throw new Error("segredo interno");
  });
  app.get("/__test/p2002", PUBLIC_TEST_ROUTE, async () => {
    throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "6", meta: { target: ["email"] } });
  });
  app.get("/__test/p2025", PUBLIC_TEST_ROUTE, async () => {
    throw new Prisma.PrismaClientKnownRequestError("nf", { code: "P2025", clientVersion: "6" });
  });
  app.post(
    "/__test/validate",
    { ...PUBLIC_TEST_ROUTE, schema: { body: z.object({ name: z.string().min(2) }) } },
    async () => ({ ok: true }),
  );
  await app.ready();
  return app;
}

describe("health", () => {
  it("GET /api/health sem sessão -> 401 no formato padrão (default-deny)", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: { code: "UNAUTHORIZED", message: expect.any(String) } });
  });
});

describe("error handler", () => {
  it("rota inexistente sem sessão -> 401 (passa pelo guard antes do 404)", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({ method: "GET", url: "/nao-existe" });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: { code: "UNAUTHORIZED", message: expect.any(String) } });
  });

  it("AppError -> status e code do erro, com details", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({ method: "GET", url: "/__test/app-error" });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: { code: "ORDER_LOCKED", message: "Pedido travado", details: { orderId: "1" } } });
  });

  it("body inválido -> 400 VALIDATION_ERROR com details", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({ method: "POST", url: "/__test/validate", payload: { name: "a" } });
    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: "name" })]));
  });

  it("JSON malformado -> 400 no formato padrão", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({
      method: "POST",
      url: "/__test/validate",
      headers: { "content-type": "application/json" },
      payload: "{nope",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe("BAD_REQUEST");
  });

  it("Prisma P2002 -> 409 CONFLICT", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({ method: "GET", url: "/__test/p2002" });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("CONFLICT");
  });

  it("Prisma P2025 -> 404 NOT_FOUND", async () => {
    const a = await appWithRoutes();
    const res = await a.inject({ method: "GET", url: "/__test/p2025" });
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe("NOT_FOUND");
  });

  it("erro genérico em produção -> 500 sem vazar mensagem/stack", async () => {
    const a = await appWithRoutes("production");
    const res = await a.inject({ method: "GET", url: "/__test/boom" });
    expect(res.statusCode).toBe(500);
    const body = res.json();
    expect(body).toEqual({ error: { code: "INTERNAL_ERROR", message: "Erro interno do servidor" } });
    expect(res.body).not.toContain("segredo interno");
    expect(res.body).not.toContain("stack");
  });
});
