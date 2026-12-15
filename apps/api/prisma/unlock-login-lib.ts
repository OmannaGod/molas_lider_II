import type { PrismaClient } from "@prisma/client";
import { clearLoginLock, normalizeLoginEmail } from "../src/modules/auth/login-guard";

/** Remove o bloqueio de login de um e-mail (recuperação quando o admin está bloqueado). */
export async function unlockLogin(prisma: PrismaClient, rawEmail: string): Promise<{ email: string; removed: number }> {
  const email = normalizeLoginEmail(rawEmail);
  return { email, removed: await clearLoginLock(prisma, email) };
}
