import type { PrismaClient } from "@prisma/client";
import { ALL_PERMISSIONS, ROLES } from "@molas/shared";

export interface UserAccess {
  active: boolean;
  group: { id: string; name: string; isSystem: boolean } | null;
  /** @deprecated espelho de `group` para compatibilidade com a Fase 1 */
  role: { key: string; name: string } | null;
  permissions: string[];
}

interface AccessRow {
  active: boolean;
  role_id: string | null;
  role_key: string | null;
  role_name: string | null;
  role_is_system: boolean | null;
  permissions: string[];
}

/**
 * Grupo e permissões efetivas do usuário. Sem grupo = sem permissões. ADMIN = todo o catálogo.
 * Roda em TODA requisição autenticada: uma query só (usuário + grupo + permissões), sem cache,
 * para revogação de acesso valer na hora.
 */
export async function getUserAccess(prisma: PrismaClient, userId: string): Promise<UserAccess> {
  const rows = await prisma.$queryRaw<AccessRow[]>`
    SELECT u."active",
           r."id"       AS role_id,
           r."key"      AS role_key,
           r."name"     AS role_name,
           r."isSystem" AS role_is_system,
           COALESCE(array_agg(p."key") FILTER (WHERE p."key" IS NOT NULL), '{}') AS permissions
      FROM "user" u
      LEFT JOIN "role" r             ON r."id" = u."roleId"
      LEFT JOIN "role_permission" rp ON rp."roleId" = r."id"
      LEFT JOIN "permission" p       ON p."id" = rp."permissionId"
     WHERE u."id" = ${userId}
     GROUP BY u."id", r."id"`;

  const user = rows[0];
  if (!user) return { active: false, group: null, role: null, permissions: [] };
  if (!user.role_id || !user.role_key || !user.role_name) {
    return { active: user.active, group: null, role: null, permissions: [] };
  }

  const keys = user.role_key === ROLES.ADMIN ? [...ALL_PERMISSIONS] : user.permissions;
  return {
    active: user.active,
    group: { id: user.role_id, name: user.role_name, isSystem: Boolean(user.role_is_system) },
    role: { key: user.role_key, name: user.role_name },
    permissions: [...new Set(keys)].sort(),
  };
}
