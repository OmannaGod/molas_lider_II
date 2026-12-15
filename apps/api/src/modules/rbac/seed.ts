import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { ALL_PERMISSIONS, PERMISSION_LABELS, ROLES } from "@molas/shared";

export const adminSeedSchema = z.object({
  name: z.string().trim().min(1, "ADMIN_NAME obrigatório"),
  email: z.string().trim().toLowerCase().pipe(z.email("ADMIN_EMAIL inválido")),
  password: z.string().min(8, "ADMIN_PASSWORD deve ter pelo menos 8 caracteres").max(128),
});

export type AdminSeedInput = z.input<typeof adminSeedSchema>;

/** Permissões do catálogo + role ADMIN com todas (idempotente, seguro a cada start). */
async function syncAdminRole(prisma: PrismaClient) {
  for (const key of ALL_PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      update: { description: PERMISSION_LABELS[key] },
      create: { key, description: PERMISSION_LABELS[key] },
    });
  }

  const role = await prisma.role.upsert({
    where: { key: ROLES.ADMIN },
    update: { isSystem: true },
    create: { key: ROLES.ADMIN, name: "Administrador", description: "Acesso total ao sistema", isSystem: true },
  });

  const permissions = await prisma.permission.findMany({ where: { key: { in: [...ALL_PERMISSIONS] } } });
  await prisma.rolePermission.createMany({
    data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
    skipDuplicates: true,
  });
  return role;
}

async function createAdminUser(prisma: PrismaClient, roleId: string, admin: z.output<typeof adminSeedSchema>) {
  const userId = randomUUID();
  const password = await hashPassword(admin.password);
  await prisma.$transaction([
    prisma.user.create({ data: { id: userId, name: admin.name, email: admin.email, emailVerified: true, roleId } }),
    prisma.account.create({ data: { id: randomUUID(), accountId: userId, providerId: "credential", userId, password } }),
  ]);
}

/**
 * Seed idempotente (dev): permissões, role ADMIN (com todas) e usuário administrador.
 * Se o admin já existe, garante a role mas NÃO altera a senha.
 */
export async function seedDatabase(prisma: PrismaClient, input: AdminSeedInput): Promise<void> {
  const admin = adminSeedSchema.parse(input);
  const role = await syncAdminRole(prisma);

  const existing = await prisma.user.findUnique({
    where: { email: admin.email },
    include: { accounts: { where: { providerId: "credential" } } },
  });

  if (!existing) {
    await createAdminUser(prisma, role.id, admin);
    return;
  }

  if (existing.roleId !== role.id) {
    await prisma.user.update({ where: { id: existing.id }, data: { roleId: role.id } });
  }
  if (existing.accounts.length === 0) {
    await prisma.account.create({
      data: {
        id: randomUUID(),
        accountId: existing.id,
        providerId: "credential",
        userId: existing.id,
        password: await hashPassword(admin.password),
      },
    });
  }
}

/**
 * Bootstrap de produção (roda a cada start do container, depois do migrate deploy):
 * - sempre: sincroniza permissões do catálogo no grupo Administrador;
 * - só se NÃO houver nenhum usuário no grupo Administrador (instalação nova): admin do env.
 * Nunca altera senha/e-mail de admin existente e nunca promove usuário comum. Com admin existente,
 * ADMIN_EMAIL/ADMIN_PASSWORD podem ser removidos do env.
 */
export async function bootstrapProduction(prisma: PrismaClient, input: AdminSeedInput): Promise<{ adminCreated: boolean }> {
  const role = await syncAdminRole(prisma);
  if ((await prisma.user.count({ where: { roleId: role.id } })) > 0) return { adminCreated: false };

  const admin = adminSeedSchema.parse(input);
  if (await prisma.user.findUnique({ where: { email: admin.email }, select: { id: true } })) {
    throw new Error(`Nenhum admin no banco, mas já existe usuário com ADMIN_EMAIL <${admin.email}>; não será promovido. Use outro e-mail.`);
  }
  await createAdminUser(prisma, role.id, admin);
  return { adminCreated: true };
}

/**
 * Dev: alinha a senha do admin (grupo Administrador) com ADMIN_PASSWORD do .env. Derruba as sessões dele e limpa
 * o bloqueio de login. Só para admin existente; nunca cria nem promove usuário.
 */
export async function resetAdminPassword(prisma: PrismaClient, input: { email: string; password: string }): Promise<void> {
  const { email, password } = adminSeedSchema.pick({ email: true, password: true }).parse(input);
  const user = await prisma.user.findFirst({
    where: { email, role: { key: ROLES.ADMIN } },
    include: { accounts: { where: { providerId: "credential" } } },
  });
  if (!user) throw new Error(`Admin <${email}> não encontrado no grupo Administrador`);
  const hash = await hashPassword(password);
  await prisma.$transaction([
    user.accounts.length > 0
      ? prisma.account.update({ where: { id: user.accounts[0]!.id }, data: { password: hash } })
      : prisma.account.create({ data: { id: randomUUID(), accountId: user.id, providerId: "credential", userId: user.id, password: hash } }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
    prisma.loginLock.deleteMany({ where: { email } }),
  ]);
}
