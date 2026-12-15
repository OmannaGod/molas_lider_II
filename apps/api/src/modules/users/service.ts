import type { Prisma, PrismaClient } from "@prisma/client";
import { ERROR_CODES, ROLES, type ListUsersQuery, type User, type UserListResponse } from "@molas/shared";
import type { Auth } from "../../lib/auth";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { pageArgs, pageMeta } from "../../lib/pagination";
import { clearLoginLock } from "../auth/login-guard";

export interface UsersDeps {
  prisma: PrismaClient;
  auth: Auth;
}

export interface CreateUserData {
  name: string;
  email: string;
  password: string;
  groupId: string;
}

export interface UpdateUserData {
  name?: string;
  email?: string;
  groupId?: string;
  active?: boolean;
}

const userSelect = {
  id: true,
  name: true,
  email: true,
  active: true,
  createdAt: true,
  updatedAt: true,
  roleId: true,
  role: { select: { id: true, name: true, key: true, isSystem: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    active: row.active,
    group: row.role ? { id: row.role.id, name: row.role.name, isSystem: row.role.isSystem } : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const conflict = (code: string, message: string) => new AppError(409, code, message);
const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Usuário não encontrado");

async function findRow(prisma: PrismaClient, id: string): Promise<UserRow> {
  const row = await prisma.user.findUnique({ where: { id }, select: userSelect });
  if (!row) throw notFound();
  return row;
}

async function assertEmailFree(prisma: PrismaClient, email: string, exceptId?: string) {
  const clash = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw conflict(ERROR_CODES.EMAIL_IN_USE, "Este e-mail já está em uso por outro usuário");
}

/** Grupo precisa existir; erro de validação no campo groupId (não 500 de FK). Retorna se é o grupo Administrador. */
async function resolveGroup(prisma: PrismaClient, groupId: string): Promise<{ isAdmin: boolean }> {
  const role = await prisma.role.findUnique({ where: { id: groupId }, select: { key: true } });
  if (!role) {
    throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", [
      { path: "groupId", message: "Grupo não encontrado" },
    ]);
  }
  return { isAdmin: role.key === ROLES.ADMIN };
}

/** Quem está agindo. isAdmin = usuário ativo do grupo Administrador. */
export interface Actor {
  id: string;
  isAdmin: boolean;
}

const isAdminMember = (row: UserRow) => row.role?.key === ROLES.ADMIN;
const isActiveAdmin = (row: UserRow) => row.active && isAdminMember(row);

const adminOnly = () =>
  new AppError(403, ERROR_CODES.FORBIDDEN, "Apenas administradores podem criar ou alterar administradores");

/** Trava global (por transação) para operações que podem reduzir o número de administradores. */
const ADMIN_GUARD_LOCK = 724_001;

/**
 * Executa `write` com a contagem de admins revalidada sob advisory lock, na mesma transação.
 * Evita que duas operações concorrentes deixem o sistema sem administrador.
 */
async function withLastAdminGuard(
  prisma: PrismaClient,
  targetId: string,
  write: (tx: Prisma.TransactionClient) => Promise<unknown>,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ADMIN_GUARD_LOCK})`;
    const target = await tx.user.findUnique({ where: { id: targetId }, select: userSelect });
    if (!target) throw notFound();
    if (isActiveAdmin(target)) {
      const others = await tx.user.count({
        where: { id: { not: targetId }, active: true, role: { key: ROLES.ADMIN } },
      });
      if (others === 0) {
        throw conflict(ERROR_CODES.LAST_ADMIN, "Operação não permitida: o sistema ficaria sem nenhum administrador ativo");
      }
    }
    await write(tx);
  }, { maxWait: 10_000, timeout: 15_000 });
}

export async function listUsers(prisma: PrismaClient, q: ListUsersQuery & { page: number; pageSize: number }): Promise<UserListResponse> {
  const where: Prisma.UserWhereInput = {
    ...(q.groupId ? { roleId: q.groupId } : {}),
    ...(q.search
      ? {
          OR: [
            { name: { contains: escapeLike(q.search), mode: "insensitive" } },
            { email: { contains: escapeLike(q.search), mode: "insensitive" } },
          ],
        }
      : {}),
  };
  // em paralelo, sem transação (BEGIN/COMMIT a mais); total e página podem divergir só sob escrita simultânea
  const [total, rows] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({ where, select: userSelect, orderBy: [{ name: "asc" }, { email: "asc" }], ...pageArgs(q) }),
  ]);
  return { data: rows.map(toUser), meta: pageMeta(q.page, q.pageSize, total) };
}

export async function getUser(prisma: PrismaClient, id: string): Promise<User> {
  return toUser(await findRow(prisma, id));
}

/** Cria usuário + credencial pela API interna do Better Auth (hash do próprio Better Auth). */
export async function createUser({ prisma, auth }: UsersDeps, actor: Actor, data: CreateUserData): Promise<User> {
  await assertEmailFree(prisma, data.email);
  const group = await resolveGroup(prisma, data.groupId);
  if (group.isAdmin && !actor.isAdmin) throw adminOnly();

  const ctx = await auth.$context;
  const created = await ctx.internalAdapter.createUser(
    { name: data.name, email: data.email, emailVerified: true, roleId: data.groupId, active: true },
    { method: "admin" },
  );
  try {
    await ctx.internalAdapter.linkAccount({
      userId: created.id,
      providerId: "credential",
      accountId: created.id,
      password: await ctx.password.hash(data.password),
    });
  } catch (err) {
    await prisma.user.delete({ where: { id: created.id } }).catch(() => undefined);
    throw err;
  }
  return getUser(prisma, created.id);
}

export async function updateUser({ prisma, auth }: UsersDeps, actor: Actor, id: string, data: UpdateUserData): Promise<User> {
  const target = await findRow(prisma, id);
  const isSelf = actor.id === id;

  if (data.email !== undefined && data.email !== target.email) await assertEmailFree(prisma, data.email, id);
  const newGroup = data.groupId !== undefined ? await resolveGroup(prisma, data.groupId) : null;

  if ((isAdminMember(target) || newGroup?.isAdmin) && !actor.isAdmin) throw adminOnly();

  const leavingAdmin = isAdminMember(target) && newGroup !== null && !newGroup.isAdmin;
  const deactivating = data.active === false && target.active;

  if (isSelf && deactivating) {
    throw conflict(ERROR_CODES.CANNOT_DEACTIVATE_SELF, "Você não pode desativar o seu próprio usuário");
  }
  if (isSelf && leavingAdmin) {
    throw conflict(ERROR_CODES.CANNOT_LEAVE_ADMIN_GROUP, "Você não pode remover a si mesmo do grupo Administrador");
  }

  const changes: Prisma.UserUpdateInput = {
    ...(data.name !== undefined ? { name: data.name } : {}),
    ...(data.email !== undefined ? { email: data.email } : {}),
    ...(data.groupId !== undefined ? { role: { connect: { id: data.groupId } } } : {}),
    ...(data.active !== undefined ? { active: data.active } : {}),
  };
  if (leavingAdmin || deactivating) {
    await withLastAdminGuard(prisma, id, (tx) => tx.user.update({ where: { id }, data: changes }));
  } else {
    await prisma.user.update({ where: { id }, data: changes });
  }
  if (deactivating) await (await auth.$context).internalAdapter.deleteUserSessions(id);
  return getUser(prisma, id);
}

/** Admin define nova senha (hash do Better Auth) e derruba as sessões do usuário. */
export async function setUserPassword({ prisma, auth }: UsersDeps, actor: Actor, id: string, password: string): Promise<void> {
  const target = await findRow(prisma, id);
  if (isAdminMember(target) && !actor.isAdmin) throw adminOnly();
  const ctx = await auth.$context;
  const hash = await ctx.password.hash(password);
  const hasCredential = await prisma.account.count({ where: { userId: id, providerId: "credential" } });
  if (hasCredential > 0) {
    await ctx.internalAdapter.updatePassword(id, hash);
  } else {
    await ctx.internalAdapter.linkAccount({ userId: id, providerId: "credential", accountId: id, password: hash });
  }
  await ctx.internalAdapter.deleteUserSessions(id);
  // nova senha definida pelo admin = desbloqueio da conta
  await clearLoginLock(prisma, target.email);
}

export async function deleteUser({ prisma }: UsersDeps, actor: Actor, id: string): Promise<void> {
  if (actor.id === id) throw conflict(ERROR_CODES.CANNOT_DELETE_SELF, "Você não pode excluir o seu próprio usuário");
  const target = await findRow(prisma, id);
  if (isAdminMember(target) && !actor.isAdmin) throw adminOnly();
  // sessões e contas caem por ON DELETE CASCADE
  await withLastAdminGuard(prisma, id, (tx) => tx.user.delete({ where: { id } }));
}
