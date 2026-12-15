import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { ERROR_CODES } from "@molas/shared";
import type { Auth } from "../lib/auth";
import type { LoginGuardConfig } from "../modules/auth/login-guard";
import { finishLogin, normalizeLoginEmail, reserveLogin, type LoginOutcome } from "../modules/auth/login-guard";
import { AppError } from "../lib/errors";
import { access } from "../plugins/access-control";

interface AuthRoutesOptions {
  auth: Auth;
  baseURL: string;
  loginGuard: LoginGuardConfig;
}

const SIGN_IN_PATH = "/api/auth/sign-in/email";

const normalizeEmail = normalizeLoginEmail;

/** Ponte Fastify -> Better Auth (Fetch API), montada em /api/auth/*. */
export const authRoutes: FastifyPluginAsync<AuthRoutesOptions> = async (app, { auth, baseURL, loginGuard }) => {
  /** Repassa ao Better Auth e devolve a resposta (status, cabeçalhos, cookies, corpo) sem enviar. */
  const forward = async (request: FastifyRequest, body: unknown = request.body) => {
    // URL repassada = rota resolvida pelo Fastify (+ query), nunca a URL crua do cliente
    const query = request.url.includes("?") ? request.url.slice(request.url.indexOf("?")) : "";
    const url = new URL(`${request.routeOptions.url}${query}`, baseURL);
    const hasBody = body !== undefined && request.method !== "GET" && request.method !== "HEAD";

    const response = await auth.handler(
      new Request(url, {
        method: request.method,
        headers: fromNodeHeaders(request.headers),
        body: hasBody ? JSON.stringify(body) : undefined,
      }),
    );

    const text = response.body ? await response.text() : "";
    if (response.status === 404 && (text === "" || text === "null")) {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, `Rota ${request.method} ${url.pathname} não encontrada`);
    }
    return { response, text };
  };

  const send = (reply: FastifyReply, { response, text }: Awaited<ReturnType<typeof forward>>) => {
    reply.status(response.status);
    response.headers.forEach((value, key) => {
      if (key !== "set-cookie" && key !== "content-length") reply.header(key, value);
    });
    const cookies = response.headers.getSetCookie();
    if (cookies.length > 0) reply.header("set-cookie", cookies);
    return reply.send(text === "" ? null : text);
  };

  const handler = async (request: FastifyRequest, reply: FastifyReply) => send(reply, await forward(request));

  /** Login: bloqueio por conta e por IP (Postgres) antes do Better Auth; registra o resultado ANTES de responder. */
  const signInHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    const raw = request.body as Record<string, unknown> | undefined;
    const email = normalizeEmail(raw?.email);
    const reservation = await reserveLogin(app.prisma, loginGuard, request.log, request.ip, email);
    let outcome: LoginOutcome = "other";
    try {
      const result = await forward(request, raw && typeof raw === "object" ? { ...raw, email } : raw);
      const status = result.response.status;
      outcome = status === 200 ? "success" : status === 401 ? "failed" : "other";
      await finishLogin(app.prisma, loginGuard, request.log, reservation, outcome);
      return send(reply, result);
    } catch (err) {
      if (outcome === "other") await finishLogin(app.prisma, loginGuard, request.log, reservation, "other").catch(() => undefined);
      throw err;
    }
  };

  // Rota estática tem prioridade sobre o curinga.
  app.post(
    SIGN_IN_PATH,
    {
      config: {
        // ÚNICA rota pública da API (regra do usuário)
        access: access.public,
        // limites do login ficam no Postgres (login-guard): por conta e por IP
        rateLimit: false,
      },
    },
    signInHandler,
  );
  // Só o necessário para a sessão do front: exigem sessão válida.
  app.get("/api/auth/get-session", { config: { access: access.authenticated } }, handler);
  app.post("/api/auth/sign-out", { config: { access: access.authenticated } }, handler);

  // Qualquer outro endpoint do Better Auth fica bloqueado (401 sem sessão, 404 com sessão).
  app.route({
    method: ["GET", "POST"],
    url: "/api/auth/*",
    config: { access: access.denied },
    handler: async (request) => {
      throw new AppError(404, ERROR_CODES.NOT_FOUND, `Rota ${request.method} ${request.url.split("?")[0]} não encontrada`);
    },
  });
};
