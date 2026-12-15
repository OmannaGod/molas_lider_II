import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ROLES, type PermissionKey } from "@molas/shared";
import { forbidden } from "../lib/errors";
import { loadAccess } from "./auth-guard";

/**
 * Acesso declarado por TODA rota (default-deny):
 * - public: sem sessão (só o login);
 * - authenticated: só sessão válida de usuário ativo (exceções: /api/me, sign-out, get-session);
 * - denied: sempre negado (401 sem sessão; o handler responde 404 com sessão);
 * - permissions/adminOnly: sessão + RBAC (ao menos uma das permissões; adminOnly = grupo Administrador).
 *
 * A decisão usa SÓ o config da rota que o Fastify resolveu (request.routeOptions.config.access),
 * nunca a string da URL (que pode vir codificada, absoluta, com barras duplas etc.).
 */
export type RouteAccess =
  | { public: true }
  | { authenticated: true }
  | { denied: true }
  | { permissions: PermissionKey[]; adminOnly?: boolean };

export interface RouteAccessEntry {
  method: string;
  url: string;
  access: RouteAccess | undefined;
}

declare module "fastify" {
  interface FastifyContextConfig {
    access?: RouteAccess;
  }
  interface FastifyInstance {
    routeAccessList: RouteAccessEntry[];
  }
}

export const access = {
  public: { public: true } as RouteAccess,
  authenticated: { authenticated: true } as RouteAccess,
  denied: { denied: true } as RouteAccess,
  any: (...permissions: PermissionKey[]): RouteAccess => ({ permissions }),
  admin: (...permissions: PermissionKey[]): RouteAccess => ({ permissions, adminOnly: true }),
};

/** Regra efetiva: rota sem declaração = exige sessão e NENHUMA permissão satisfaz (negado). */
const DEFAULT_RULE: RouteAccess = { permissions: [], adminOnly: true };

async function enforce(request: FastifyRequest, reply: FastifyReply) {
  const declared = request.routeOptions.config?.access;
  // rota não encontrada: só exige sessão (401 sem sessão; com sessão segue para o 404)
  const notFound = request.routeOptions.url === undefined;
  if (declared && "public" in declared) return;

  const userAccess = await loadAccess(request, reply);
  if (notFound) return;

  const rule = declared ?? DEFAULT_RULE;
  if ("public" in rule || "authenticated" in rule || "denied" in rule) return;
  if (rule.adminOnly && userAccess.role?.key !== ROLES.ADMIN) {
    throw forbidden("Apenas o grupo Administrador pode acessar este recurso");
  }
  if (!declared || (rule.permissions.length > 0 && !rule.permissions.some((p) => userAccess.permissions.includes(p)))) {
    throw forbidden();
  }
}

/** Registrar ANTES das rotas. Toda rota precisa declarar `config.access` (senão o boot falha). */
export function registerAccessControl(app: FastifyInstance): void {
  const list: RouteAccessEntry[] = [];
  app.decorate("routeAccessList", list);

  app.addHook("onRoute", (route) => {
    const rule = (route.config as { access?: RouteAccess } | undefined)?.access;
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    // OPTIONS: preflight do CORS (respondido pelo @fastify/cors antes deste hook)
    if (!rule && !methods.every((m) => m === "OPTIONS")) {
      throw new Error(`Rota ${methods.join(",")} ${route.url} sem config.access (default-deny)`);
    }
    for (const method of methods) list.push({ method, url: route.url, access: rule });
  });

  // Toda requisição passa aqui, qualquer que seja a URL. Só o preflight CORS (método OPTIONS) é dispensado.
  app.addHook("onRequest", async (request, reply) => {
    if (request.method === "OPTIONS") return;
    await enforce(request, reply);
  });
}
