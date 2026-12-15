import { PrismaClient } from "@prisma/client";
import type { Env } from "../config/env";

export function createPrisma(env: Pick<Env, "DATABASE_URL" | "NODE_ENV">): PrismaClient {
  return new PrismaClient({
    datasourceUrl: env.DATABASE_URL,
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}
