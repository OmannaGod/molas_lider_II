import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { verifyPassword } from "better-auth/crypto";
import { ALL_PERMISSIONS, ROLES } from "@molas/shared";
import { bootstrapProduction, resetAdminPassword } from "../src/modules/rbac/seed";
import { resetDb, testPrisma as prisma } from "./helpers";

const ENV_ADMIN = { name: "Administrador", email: "admin@molaslider.com.br", password: "SenhaProd#2026" };

beforeEach(() => resetDb());
afterAll(() => prisma.$disconnect());

const admins = () => prisma.user.findMany({ where: { role: { key: ROLES.ADMIN } }, include: { accounts: true } });

describe("bootstrapProduction (roda a cada start do container)", () => {
  it("banco vazio: cria permissões, grupo Administrador e o admin do env", async () => {
    const r = await bootstrapProduction(prisma, ENV_ADMIN);
    expect(r).toEqual({ adminCreated: true });
    expect(await prisma.permission.count()).toBe(ALL_PERMISSIONS.length);
    const list = await admins();
    expect(list).toHaveLength(1);
    expect(list[0]!.email).toBe(ENV_ADMIN.email);
    expect(await verifyPassword({ hash: list[0]!.accounts[0]!.password!, password: ENV_ADMIN.password })).toBe(true);
  });

  it("já existe admin (e-mail trocado pela tela): não cria outro, não mexe na senha", async () => {
    await bootstrapProduction(prisma, ENV_ADMIN);
    const [admin] = await admins();
    await prisma.user.update({ where: { id: admin!.id }, data: { email: "dono@novo.com" } });

    const r = await bootstrapProduction(prisma, { ...ENV_ADMIN, password: "OutraSenha#999" });
    expect(r).toEqual({ adminCreated: false });
    const list = await admins();
    expect(list.map((u) => u.email)).toEqual(["dono@novo.com"]);
    expect(list[0]!.accounts[0]!.password).toBe(admin!.accounts[0]!.password);
  });

  it("já existe admin: ADMIN_* pode ficar vazio (senha não precisa continuar no env)", async () => {
    await bootstrapProduction(prisma, ENV_ADMIN);
    await expect(bootstrapProduction(prisma, { name: "", email: "", password: "" })).resolves.toEqual({ adminCreated: false });
  });

  it("já existe admin: sincroniza permissões novas do catálogo no grupo Administrador", async () => {
    await bootstrapProduction(prisma, ENV_ADMIN);
    await prisma.rolePermission.deleteMany();
    await prisma.permission.deleteMany();
    await bootstrapProduction(prisma, { name: "", email: "", password: "" });
    const role = await prisma.role.findUniqueOrThrow({ where: { key: ROLES.ADMIN }, include: { permissions: true } });
    expect(role.permissions).toHaveLength(ALL_PERMISSIONS.length);
  });

  it("sem admin e sem ADMIN_EMAIL/ADMIN_PASSWORD válidos: erro claro, nada de admin criado", async () => {
    await expect(bootstrapProduction(prisma, { name: "", email: "", password: "" })).rejects.toThrow(/ADMIN_EMAIL/);
    expect(await admins()).toHaveLength(0);
  });

  it("sem admin mas o e-mail do env já é de um usuário comum: erro, não promove ninguém", async () => {
    await bootstrapProduction(prisma, ENV_ADMIN);
    const [admin] = await admins();
    await prisma.user.update({ where: { id: admin!.id }, data: { roleId: null } });
    await expect(bootstrapProduction(prisma, ENV_ADMIN)).rejects.toThrow(/já existe/);
    expect(await admins()).toHaveLength(0);
  });
});

describe("resetAdminPassword (dev: pnpm admin:reset-password)", () => {
  it("troca a senha do admin do env, derruba sessões e limpa bloqueio de login", async () => {
    await bootstrapProduction(prisma, ENV_ADMIN);
    const [admin] = await admins();
    await prisma.session.create({ data: { id: "s1", token: "t1", userId: admin!.id, expiresAt: new Date(Date.now() + 3600_000) } });
    await prisma.loginLock.create({ data: { email: ENV_ADMIN.email, failures: 9, lockedUntil: new Date(Date.now() + 3600_000) } });

    await resetAdminPassword(prisma, { email: ` ${ENV_ADMIN.email.toUpperCase()} `, password: "Nova#Senha#2027" });

    const [after] = await admins();
    expect(await verifyPassword({ hash: after!.accounts[0]!.password!, password: "Nova#Senha#2027" })).toBe(true);
    expect(await prisma.session.count({ where: { userId: admin!.id } })).toBe(0);
    expect(await prisma.loginLock.count()).toBe(0);
  });

  it("e-mail que não é de admin: erro claro, nada muda", async () => {
    await expect(resetAdminPassword(prisma, { email: "ninguem@x.com", password: "Nova#Senha#2027" })).rejects.toThrow(/não encontrado/);
  });
});
