import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, resetDb, testPrisma as prisma } from "./helpers";

const SQL = readFileSync(new URL("../prisma/migrations/20261215010000_os_permissao_unica/migration.sql", import.meta.url), "utf8");

/** Roda a migração de novo sobre um estado "antigo" montado à mão (o banco de teste já está migrado). */
async function runMigration() {
  const statements = SQL.split(/;\s*\n/)
    .map((s) => s.replace(/^--.*$/gm, "").trim())
    .filter(Boolean);
  for (const s of statements) await prisma.$executeRawUnsafe(s);
}

async function role(key: string, perms: string[]) {
  const ps = await prisma.permission.findMany({ where: { key: { in: perms } } });
  return prisma.role.create({ data: { key, name: key, permissions: { create: ps.map((p) => ({ permissionId: p.id })) } } });
}
const keysOf = async (roleId: string) =>
  (await prisma.rolePermission.findMany({ where: { roleId }, include: { permission: true } })).map((rp) => rp.permission.key).sort();

beforeEach(async () => {
  await resetDb();
  await seedDatabase(prisma, ADMIN);
});
afterAll(() => prisma.$disconnect());

describe("migração 20261215010000_os_permissao_unica", () => {
  it("quem tinha ordens_servico.criar/editar ganha ver; as chaves antigas somem; os outros grupos não mudam", async () => {
    await prisma.permission.createMany({
      data: [
        { key: "ordens_servico.criar", description: "Criar" },
        { key: "ordens_servico.editar", description: "Editar" },
      ],
    });
    const soCriar = await role("SO_CRIAR", ["ordens_servico.criar"]);
    const verEditar = await role("VER_EDITAR", ["ordens_servico.ver", "ordens_servico.editar", "ordens_servico.excluir"]);
    const outro = await role("OUTRO", ["cobrancas.ver"]);

    await runMigration();

    expect(await keysOf(soCriar.id)).toEqual(["ordens_servico.ver"]);
    expect(await keysOf(verEditar.id)).toEqual(["ordens_servico.excluir", "ordens_servico.ver"]);
    expect(await keysOf(outro.id)).toEqual(["cobrancas.ver"]);
    expect(await prisma.permission.count({ where: { key: { in: ["ordens_servico.criar", "ordens_servico.editar"] } } })).toBe(0);
    // idempotente: rodar de novo não muda nada
    await runMigration();
    expect(await keysOf(soCriar.id)).toEqual(["ordens_servico.ver"]);
  });
});
