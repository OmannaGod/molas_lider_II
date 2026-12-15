import Fastify, { type FastifyInstance } from "fastify";
import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from "fastify-type-provider-zod";
import type { PrismaClient } from "@prisma/client";
import { ERROR_CODES } from "@molas/shared";
import type { Env } from "./config/env";
import { AppError } from "./lib/errors";
import { createAuth, type Auth } from "./lib/auth";
import { createPrisma } from "./lib/prisma";
import { registerErrorHandling } from "./plugins/error-handler";
import { registerAccessControl } from "./plugins/access-control";
import { healthRoutes } from "./routes/health";
import { authRoutes } from "./routes/auth";
import { meRoutes } from "./routes/me";
import { adminRoutes } from "./routes/admin";
import { permissionRoutes } from "./routes/permissions";
import { groupRoutes } from "./routes/groups";
import { userRoutes } from "./routes/users";
import { clienteRoutes } from "./routes/clientes";
import { lookupRoutes } from "./routes/lookup";
import { colaboradorRoutes } from "./routes/colaboradores";
import { documentoRoutes } from "./routes/documentos";
import { fornecedorRoutes } from "./routes/fornecedores";
import { ordemServicoRoutes } from "./routes/ordens-servico";
import { cobrancaRoutes } from "./routes/cobrancas";
import { createLookupService, type LookupService } from "./modules/lookup/service";
import { createStorage, type Storage } from "./lib/storage";

export interface BuildAppOptions {
  env: Env;
  /** Injetável nos testes; se omitido, a app cria (e fecha no onClose) o próprio client. */
  prisma?: PrismaClient;
  /** Storage dos anexos (S3/RustFS); omitido = criado a partir das S3_* (null se não configurado). */
  storage?: Storage | null;
  /** Consultas CNPJ/CEP: fetch falso e timeout nos testes. */
  lookupFetch?: typeof fetch;
  lookupTimeoutMs?: number;
}

declare module "fastify" {
  interface FastifyInstance {
    prisma: PrismaClient;
    auth: Auth;
    storage: Storage | null;
    lookup: LookupService;
  }
}

export async function buildApp({ env, prisma: injected, storage, lookupFetch, lookupTimeoutMs }: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === "test" ? "silent" : env.LOG_LEVEL,
      redact: ["req.headers.cookie", "req.headers.authorization", 'res.headers["set-cookie"]'],
    },
    // número de hops vira função (a tipagem do Fastify não aceita number)
    trustProxy:
      typeof env.TRUST_PROXY === "number"
        ? ((hops: number) => (_addr: string, i: number) => i < hops)(env.TRUST_PROXY)
        : env.TRUST_PROXY,
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  const prisma = injected ?? createPrisma(env);
  const auth = createAuth(env, prisma);
  app.decorate("prisma", prisma);
  app.decorate("auth", auth);
  app.decorate("storage", storage === undefined ? createStorage(env) : storage);
  app.decorate("lookup", createLookupService({ fetch: lookupFetch, timeoutMs: lookupTimeoutMs }));
  if (!injected) app.addHook("onClose", async () => prisma.$disconnect());

  await app.register(helmet);
  await app.register(cors, {
    origin: env.WEB_URL,
    credentials: true,
    // o front lê Retry-After do 429 do login
    exposedHeaders: ["Retry-After"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
    errorResponseBuilder: (_req, ctx) =>
      new AppError(
        429,
        ERROR_CODES.RATE_LIMITED,
        `Muitas requisições. Tente novamente em ${Math.max(1, Math.ceil(ctx.ttl / 1000))} segundos.`,
      ),
  });

  // depois do CORS/rate limit (401 sai com cabeçalhos CORS) e antes das rotas (onRoute valida config.access)
  registerAccessControl(app);

  await app.register(healthRoutes);
  await app.register(authRoutes, { auth, baseURL: env.BETTER_AUTH_URL, loginGuard: env });
  await app.register(meRoutes);
  await app.register(adminRoutes);
  await app.register(permissionRoutes);
  await app.register(groupRoutes);
  await app.register(userRoutes);
  await app.register(clienteRoutes);
  await app.register(lookupRoutes);
  await app.register(colaboradorRoutes);
  await app.register(documentoRoutes);
  await app.register(fornecedorRoutes);
  await app.register(ordemServicoRoutes);
  await app.register(cobrancaRoutes);

  return app;
}
