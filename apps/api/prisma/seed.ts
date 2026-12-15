import { PrismaClient } from "@prisma/client";
import { seedDatabase } from "../src/modules/rbac/seed";

// Seed usa conexão direta (DIRECT_URL): roda fora do pool da app.
const prisma = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });

try {
  await seedDatabase(prisma, {
    name: process.env.ADMIN_NAME ?? "",
    email: process.env.ADMIN_EMAIL ?? "",
    password: process.env.ADMIN_PASSWORD ?? "",
  });
  console.log(`Seed ok: permissões, role ADMIN e admin <${process.env.ADMIN_EMAIL?.trim().toLowerCase()}>.`);
} catch (err) {
  console.error("Seed falhou:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
