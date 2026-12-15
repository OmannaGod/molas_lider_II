import { randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  ALL_PERMISSIONS,
  ERROR_CODES,
  ROLES,
  type Group,
  type GroupListResponse,
  type PaginationQuery,
  type PermissionKey,
} from "@molas/shared";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { pageArgs, pageMeta } from "../../lib/pagination";
import { syncPermissionCatalog } from "../rbac/catalog";

export interface CreateGroupData {
  name: string;
  description: string | null;
  permissions: PermissionKey[];
}
export type UpdateGroupData = Partial<CreateGroupData>;

const groupInclude = {
  permissions: { select: { permission: { select: { key: true } } } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude;

type RoleRow = Prisma.RoleGetPayload<{ include: typeof groupInclude }>;

function toGroup(row: RoleRow): Group {
  const permissions = row.key === ROLES.ADMIN ? [...ALL_PERMISSIONS] : row.permissions.map((p) => p.permission.key);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissions: [...new Set(permissions)].sort(),
    userCount: row._count.users,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Grupo não encontrado");
const systemProtected = (message: string) => new AppError(409, ERROR_CODES.SYSTEM_GROUP_PROTECTED, message);

async function assertNameFree(prisma: PrismaClient, name: string, exceptId?: string) {
  const clash = await prisma.role.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw new AppError(409, ERROR_CODES.GROUP_NAME_IN_USE, `Já existe um grupo chamado "${name}"`);
}

async function setPermissions(tx: Prisma.TransactionClient, roleId: string, keys: PermissionKey[], ids: Map<PermissionKey, string>) {
  await tx.rolePermission.deleteMany({ where: { roleId } });
  if (keys.length === 0) return;
  await tx.rolePermission.createMany({
    data: keys.map((key) => ({ roleId, permissionId: ids.get(key)! })),
    skipDuplicates: true,
  });
}

async function findRow(prisma: PrismaClient, id: string) {
  const row = await prisma.role.findUnique({ where: { id }, include: groupInclude });
  if (!row) throw notFound();
  return row;
}

export async function listGroups(prisma: PrismaClient, q: PaginationQuery): Promise<GroupListResponse> {
  const where: Prisma.RoleWhereInput = q.search ? { name: { contains: escapeLike(q.search), mode: "insensitive" } } : {};
  // em paralelo, sem transação (BEGIN/COMMIT a mais)
  const [total, rows] = await Promise.all([
    prisma.role.count({ where }),
    prisma.role.findMany({ where, include: groupInclude, orderBy: { name: "asc" }, ...pageArgs(q) }),
  ]);
  return { data: rows.map(toGroup), meta: pageMeta(q.page, q.pageSize, total) };
}

export async function getGroup(prisma: PrismaClient, id: string): Promise<Group> {
  return toGroup(await findRow(prisma, id));
}

export async function createGroup(prisma: PrismaClient, data: CreateGroupData): Promise<Group> {
  await assertNameFree(prisma, data.name);
  const ids = await syncPermissionCatalog(prisma);
  const id = await prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: { key: `GRP_${randomBytes(6).toString("hex").toUpperCase()}`, name: data.name, description: data.description },
    });
    await setPermissions(tx, role.id, data.permissions, ids);
    return role.id;
  });
  return getGroup(prisma, id);
}

export async function updateGroup(prisma: PrismaClient, id: string, data: UpdateGroupData): Promise<Group> {
  const current = await findRow(prisma, id);

  if (current.isSystem) {
    if (data.name !== undefined && data.name !== current.name) {
      throw systemProtected("O grupo Administrador não pode ser renomeado");
    }
    if (data.permissions !== undefined) {
      const same =
        data.permissions.length === ALL_PERMISSIONS.length && ALL_PERMISSIONS.every((k) => data.permissions!.includes(k));
      if (!same) throw systemProtected("As permissões do grupo Administrador não podem ser alteradas");
    }
  }
  if (data.name !== undefined && data.name !== current.name) await assertNameFree(prisma, data.name, id);

  const ids = data.permissions !== undefined && !current.isSystem ? await syncPermissionCatalog(prisma) : null;
  await prisma.$transaction(async (tx) => {
    await tx.role.update({
      where: { id },
      data: {
        ...(data.name !== undefined && !current.isSystem ? { name: data.name } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
      },
    });
    if (ids && data.permissions) await setPermissions(tx, id, data.permissions, ids);
  });
  return getGroup(prisma, id);
}

export async function deleteGroup(prisma: PrismaClient, id: string): Promise<void> {
  const current = await findRow(prisma, id);
  if (current.isSystem) throw systemProtected("O grupo Administrador não pode ser excluído");
  if (current._count.users > 0) {
    const n = current._count.users;
    throw new AppError(
      409,
      ERROR_CODES.GROUP_HAS_USERS,
      `Não é possível excluir: o grupo tem ${n} usuário${n > 1 ? "s" : ""}. Mova-os para outro grupo antes.`,
      { userCount: n },
    );
  }
  await prisma.role.delete({ where: { id } });
}
