import { readFileSync } from "node:fs";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedDatabase } from "../src/modules/rbac/seed";
import { ADMIN, resetDb, testPrisma as prisma } from "./helpers";

/** Roda uma migração de novo sobre um estado "antigo" montado à mão (o banco de teste já está migrado). */
async function runMigration(name: string) {
  const sql = readFileSync(new URL(`../prisma/migrations/${name}/migration.sql`, import.meta.url), "utf8");
  const statements = sql
    .split(/;\s*\n/)
    .map((s) => s.replace(/^--.*$/gm, "").trim())
    .filter(Boolean);
  for (const s of statements) await prisma.$executeRawUnsafe(s);
}

/** Recria chaves que já saíram do catálogo (o seed só cria as atuais). */
const oldKeys = (...keys: string[]) =>
  prisma.permission.createMany({ data: keys.map((key) => ({ key, description: key })), skipDuplicates: true });

async function role(key: string, perms: string[]) {
  const ps = await prisma.permission.findMany({ where: { key: { in: perms } } });
  expect(ps).toHaveLength(perms.length);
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
  const M = "20261215010000_os_permissao_unica";
  it("quem tinha ordens_servico.criar/editar ganha ver; as chaves antigas somem; os outros grupos não mudam", async () => {
    await oldKeys("ordens_servico.criar", "ordens_servico.editar", "ordens_servico.excluir");
    const soCriar = await role("SO_CRIAR", ["ordens_servico.criar"]);
    const verEditar = await role("VER_EDITAR", ["ordens_servico.ver", "ordens_servico.editar", "ordens_servico.excluir"]);
    const outro = await role("OUTRO", ["cobrancas.ver"]);

    await runMigration(M);

    expect(await keysOf(soCriar.id)).toEqual(["ordens_servico.ver"]);
    expect(await keysOf(verEditar.id)).toEqual(["ordens_servico.excluir", "ordens_servico.ver"]);
    expect(await keysOf(outro.id)).toEqual(["cobrancas.ver"]);
    expect(await prisma.permission.count({ where: { key: { in: ["ordens_servico.criar", "ordens_servico.editar"] } } })).toBe(0);
    // idempotente: rodar de novo não muda nada
    await runMigration(M);
    expect(await keysOf(soCriar.id)).toEqual(["ordens_servico.ver"]);
  });
});

describe("migração 20261215020000_os_excluir_com_ver", () => {
  const M = "20261215020000_os_excluir_com_ver";
  it("apaga ordens_servico.excluir e os vínculos; quem tem ver continua (e passa a excluir pela rota)", async () => {
    await oldKeys("ordens_servico.excluir");
    const verExcluir = await role("VER_EXCLUIR", ["ordens_servico.ver", "ordens_servico.excluir"]);
    const outro = await role("OUTRO", ["cobrancas.ver"]);

    await runMigration(M);

    expect(await keysOf(verExcluir.id)).toEqual(["ordens_servico.ver"]);
    expect(await keysOf(outro.id)).toEqual(["cobrancas.ver"]);
    expect(await prisma.permission.count({ where: { key: "ordens_servico.excluir" } })).toBe(0);
    await runMigration(M);
    expect(await keysOf(verExcluir.id)).toEqual(["ordens_servico.ver"]);
  });
});

describe("migração 20261215040000_rg_normalizado", () => {
  const M = "20261215040000_rg_normalizado";
  it("normaliza só os RGs que viram 8-9 caracteres (dígitos, último pode ser X); o resto fica igual", async () => {
    const casos: [string | null, string | null][] = [
      ["39.567.553-4", "395675534"],
      ["12.345.678-x", "12345678X"],
      ["1234567-8", "12345678"],
      ["395675534", "395675534"],
      ["MG-12.345.678", "MG-12.345.678"],
      ["1.234.567", "1.234.567"],
      ["12.345.678.901", "12.345.678.901"],
      [null, null],
    ];
    const ids: string[] = [];
    for (const [rg] of casos) ids.push((await prisma.colaborador.create({ data: { nomeCompleto: "C", rg } })).id);
    await runMigration(M);
    for (const [i, [, esperado]] of casos.entries())
      expect((await prisma.colaborador.findUniqueOrThrow({ where: { id: ids[i] } })).rg).toBe(esperado);
  });
});
