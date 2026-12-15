// Uso: pnpm login:unlock admin@empresa.com
import { PrismaClient } from "@prisma/client";
import { unlockLogin } from "./unlock-login-lib";

const email = process.argv[2];
if (!email) {
  console.error("Uso: pnpm login:unlock <email>");
  process.exit(1);
}

// conexão direta (DIRECT_URL), fora do pool da app
const prisma = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL ?? process.env.DATABASE_URL });
try {
  const { email: normalized, removed } = await unlockLogin(prisma, email);
  console.log(removed > 0 ? `Bloqueio de login removido para <${normalized}>.` : `Nenhum bloqueio ativo para <${normalized}>.`);
} catch (err) {
  console.error("Falha ao desbloquear:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
