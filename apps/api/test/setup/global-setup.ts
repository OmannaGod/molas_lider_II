import { execSync } from "node:child_process";
import { loadTestEnv } from "./test-env";
import { parseEnv } from "../../src/config/env";
import { createStorage } from "../../src/lib/storage";

export default async function setup(): Promise<void> {
  loadTestEnv();
  // binário direto (pnpm exec reinstalaria deps se o lockfile/manifest mudou, e falha com o dev server segurando a DLL do Prisma)
  execSync("node ./node_modules/prisma/build/index.js migrate deploy", { stdio: "pipe", env: process.env });
  // bucket de teste separado do de dev (RustFS do docker compose); sem S3_* os testes de anexo são pulados
  await createStorage(parseEnv(process.env))?.ensureBucket();
}
