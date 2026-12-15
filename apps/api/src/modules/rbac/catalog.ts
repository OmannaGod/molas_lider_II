import type { PrismaClient } from "@prisma/client";
import { PERMISSION_CATALOG, type PermissionKey } from "@molas/shared";

/** Garante no banco as linhas de Permission do catálogo (o catálogo vive no código). Retorna key -> id. */
export async function syncPermissionCatalog(prisma: PrismaClient): Promise<Map<PermissionKey, string>> {
  const ids = new Map<PermissionKey, string>();
  for (const { key, label } of PERMISSION_CATALOG) {
    const row = await prisma.permission.upsert({
      where: { key },
      update: { description: label },
      create: { key, description: label },
    });
    ids.set(key, row.id);
  }
  return ids;
}
