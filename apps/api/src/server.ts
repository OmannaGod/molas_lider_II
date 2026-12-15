import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "./config/env";
import { buildApp } from "./app";

const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const env = parseEnv(process.env);
const app = await buildApp({ env });

const shutdown = async (signal: string) => {
  app.log.info(`${signal} recebido, encerrando`);
  await app.close();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await app.listen({ port: env.API_PORT, host: env.API_HOST });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
