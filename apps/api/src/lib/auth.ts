import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { ERROR_CODES } from "@molas/shared";
import type { PrismaClient } from "@prisma/client";
import type { Env } from "../config/env";

export function createAuth(env: Env, prisma: PrismaClient) {
  return betterAuth({
    appName: "Molas Líder",
    baseURL: env.BETTER_AUTH_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.WEB_URL],
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      // Cadastro público desligado: só o admin cria usuários (fase futura).
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 dias
      updateAge: 60 * 60 * 24, // renova 1x/dia
    },
    user: {
      additionalFields: {
        roleId: { type: "string", required: false, input: false },
        active: { type: "boolean", required: false, input: false, defaultValue: true },
      },
    },
    advanced: {
      useSecureCookies: env.NODE_ENV === "production",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      // Explícito: o padrão do Better Auth desliga a checagem de origem quando NODE_ENV=test.
      disableOriginCheck: false,
    },
    databaseHooks: {
      session: {
        create: {
          // Roda só depois da senha conferida: usuário inativo não ganha sessão (senha errada segue 401).
          before: async (session) => {
            const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { active: true } });
            if (!user?.active) {
              throw new APIError("FORBIDDEN", {
                code: ERROR_CODES.USER_INACTIVE,
                message: "Usuário inativo. Fale com o administrador.",
              });
            }
          },
        },
      },
    },
    // Rate limit fica no Fastify (@fastify/rate-limit), mais restrito no sign-in.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
