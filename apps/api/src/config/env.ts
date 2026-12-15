import { z } from "zod";

/** Variável vazia ("S3_ENDPOINT=") conta como ausente. */
const blankAsUndefined = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema);

/** URL de conexão com ?pgbouncer=true. */
function usesPgBouncer(url: string): boolean {
  try {
    return new URL(url).searchParams.get("pgbouncer") === "true";
  } catch {
    return false;
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  API_PORT: z.coerce.number().int().positive().default(3333),
  // só localhost por padrão; 0.0.0.0 (rede) apenas se configurado
  API_HOST: z.string().min(1).default("127.0.0.1"),
  /** App: SEMPRE via pgbouncer (transaction mode). Exige ?pgbouncer=true (Prisma sem prepared statements nomeados). */
  DATABASE_URL: z.url().refine(usesPgBouncer, "deve passar pelo pgbouncer com ?pgbouncer=true (ver .env.example)"),
  /** Migrations/seed: direto no postgres (sessão/advisory lock), nunca pelo pgbouncer. */
  DIRECT_URL: z.url().refine((v) => !usesPgBouncer(v), "deve ser a conexão direta do postgres, sem ?pgbouncer=true"),
  WEB_URL: z.url(),
  BETTER_AUTH_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "deve ter pelo menos 32 caracteres"),
  // Proteção do login contra força bruta (estado no Postgres)
  LOGIN_IP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10_000).default(20),
  LOGIN_IP_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  LOGIN_ACCOUNT_MAX_FAILURES: z.coerce.number().int().min(1).max(100).default(5),
  LOGIN_LOCK_BASE_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  LOGIN_LOCK_MAX_MINUTES: z.coerce.number().int().min(1).max(43_200).default(1440),
  // Storage S3 (RustFS) dos anexos. Opcional: sem endpoint/bucket/chaves as rotas de anexo respondem 503.
  S3_ENDPOINT: blankAsUndefined(z.url().optional()),
  S3_REGION: blankAsUndefined(z.string().trim().min(1).default("us-east-1")),
  S3_BUCKET: blankAsUndefined(z.string().trim().min(3).optional()),
  S3_ACCESS_KEY: blankAsUndefined(z.string().min(1).optional()),
  S3_SECRET_KEY: blankAsUndefined(z.string().min(1).optional()),
  S3_FORCE_PATH_STYLE: blankAsUndefined(
    z.enum(["true", "false"], { error: "Use true ou false" }).default("true").transform((v) => v === "true"),
  ),
  /**
   * Proxies confiáveis para X-Forwarded-For (define request.ip, usado no rate limit).
   * false (padrão) = ignora XFF. "true" só se a API NUNCA for exposta diretamente.
   * Número = quantidade de hops; ou lista de IPs/CIDRs separados por vírgula.
   */
  TRUST_PROXY: z
    .string()
    .trim()
    .optional()
    .transform((v): boolean | number | string[] => {
      if (!v || v === "false") return false;
      if (v === "true") return true;
      if (/^\d+$/.test(v)) return Number(v);
      return v.split(",").map((s) => s.trim()).filter(Boolean);
    }),
}).refine((env) => env.DATABASE_URL !== env.DIRECT_URL, {
  path: ["DIRECT_URL"],
  message: "deve ser diferente de DATABASE_URL (app via pgbouncer, migrations direto no postgres)",
});

export type Env = z.infer<typeof envSchema>;

/** Valida variáveis de ambiente. Lança erro listando cada variável inválida/ausente. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Variáveis de ambiente inválidas:\n${lines.join("\n")}`);
  }
  return result.data;
}
