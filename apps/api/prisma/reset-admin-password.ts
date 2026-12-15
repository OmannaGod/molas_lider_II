// Dev: pnpm admin:reset-password -> senha do admin (ADMIN_EMAIL) = ADMIN_PASSWORD do .env.
import { PrismaClient } from "@prisma/client";
import { ZodError } from "zod";
import { resetAdminPassword } from "../src/modules/rbac/seed";

// conexão direta (DIRECT_URL), fora do pool da app
const prisma = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });
try {
  await resetAdminPassword(prisma, { email: process.env.ADMIN_EMAIL ?? "", password: process.env.ADMIN_PASSWORD ?? "" });
  console.log(`Senha do admin <${process.env.ADMIN_EMAIL?.trim().toLowerCase()}> sincronizada com o .env (sessões encerradas).`);
} catch (err) {
  const msg = err instanceof ZodError ? err.issues.map((i) => i.message).join("; ") : err instanceof Error ? err.message : String(err);
  console.error(`Falhou: ${msg}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
