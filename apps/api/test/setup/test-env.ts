import { existsSync } from "node:fs";
import { resolve } from "node:path";

const TEST_DB = "/molas_lider_test";

/**
 * Carrega o .env da raiz e aponta para o banco molas_lider_test.
 * Igual à produção: a app (DATABASE_URL) passa pelo pgbouncer; migrations (DIRECT_URL) vão direto no postgres.
 */
export function loadTestEnv(): void {
  const rootEnv = resolve(import.meta.dirname, "../../../../.env");
  if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

  const { DATABASE_URL: pooled, DIRECT_URL: direct } = process.env;
  if (!pooled || !direct) throw new Error("DATABASE_URL/DIRECT_URL ausentes: crie o .env na raiz a partir do .env.example");
  const app = new URL(pooled);
  app.pathname = TEST_DB;
  const migrations = new URL(direct);
  migrations.pathname = TEST_DB;
  process.env.DATABASE_URL = app.toString();
  process.env.DIRECT_URL = migrations.toString();
  // anexos: bucket próprio dos testes (nunca o de dev)
  if (process.env.S3_ENDPOINT) process.env.S3_BUCKET = "molas-lider-test";
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "silent";
}
