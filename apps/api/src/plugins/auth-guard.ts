import type { FastifyReply, FastifyRequest } from "fastify";
import { fromNodeHeaders } from "better-auth/node";
import { unauthorized } from "../lib/errors";
import { getUserAccess, type UserAccess } from "../modules/rbac/access";

export interface AuthContext {
  user: { id: string; name: string; email: string };
  sessionId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    authContext?: AuthContext;
    access?: UserAccess;
  }
}

async function loadSession(request: FastifyRequest, reply?: FastifyReply): Promise<AuthContext> {
  if (request.authContext) return request.authContext;
  const { headers, response: result } = await request.server.auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
    returnHeaders: true,
  });
  // Sessão renovada (updateAge): repassa o cookie novo para o navegador.
  const cookies = headers.getSetCookie();
  if (reply && cookies.length > 0) reply.header("set-cookie", cookies);
  if (!result) throw unauthorized();
  request.authContext = {
    user: { id: result.user.id, name: result.user.name, email: result.user.email },
    sessionId: result.session.id,
  };
  return request.authContext;
}

/**
 * Carrega (com cache por requisição) grupo + permissões do usuário logado.
 * Usuário inativo (ou apagado) com sessão ainda válida -> 401.
 */
export async function loadAccess(request: FastifyRequest, reply?: FastifyReply): Promise<UserAccess> {
  if (request.access) return request.access;
  const { user } = await loadSession(request, reply);
  const access = await getUserAccess(request.server.prisma, user.id);
  if (!access.active) throw unauthorized("Usuário inativo");
  request.access = access;
  return access;
}
