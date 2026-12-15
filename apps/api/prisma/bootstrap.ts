import { PrismaClient } from "@prisma/client";
import { ZodError } from "zod";
import { bootstrapProduction } from "../src/modules/rbac/seed";

// Produção: roda no entrypoint depois do `prisma migrate deploy` (ver docs/deploy.md).
const prisma = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });

try {
  const { adminCreated } = await bootstrapProduction(prisma, {
    name: process.env.ADMIN_NAME || "Administrador",
    email: process.env.ADMIN_EMAIL ?? "",
    password: process.env.ADMIN_PASSWORD ?? "",
  });
  console.log(
    adminCreated
      ? `Bootstrap: instalação nova, admin <${process.env.ADMIN_EMAIL?.trim().toLowerCase()}> criado.`
      : "Bootstrap: permissões sincronizadas; admin já existe (nada criado).",
  );
} catch (err) {
  const msg = err instanceof ZodError ? err.issues.map((i) => i.message).join("; ") : err instanceof Error ? err.message : String(err);
  console.error(`Bootstrap falhou: ${msg}`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
