import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { ALL_PERMISSIONS, PERMISSIONS } from "@molas/shared";
import { seedDatabase } from "../src/modules/rbac/seed";
import { getUserAccess } from "../src/modules/rbac/access";
import { listUsers } from "../src/modules/users/service";
import { listGroups } from "../src/modules/groups/service";
import { ADMIN, createTestUser, resetDb, testPrisma } from "./helpers";

// Client separado que registra cada comando enviado ao banco (via pgbouncer, como a app).
// Com ?pgbouncer=true o Prisma envolve CADA query em BEGIN; DEALLOCATE ALL; <query>; COMMIT (envelope do modo
// pgbouncer), um envelope por OPERAÇÃO do Prisma (findMany com include = 1 envelope, 2 queries).
// `sql` = só as queries da aplicação; `begins` = envelopes = operações. Sem $transaction, listagem = 2 operações
// (count + página em paralelo); um $transaction juntaria as duas num BEGIN só.
let raw: string[] = [];
const counted = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL, log: [{ emit: "event", level: "query" }] });
counted.$on("query", (e) => raw.push(e.query));
const ENVELOPE = /^(BEGIN|COMMIT|ROLLBACK|DEALLOCATE ALL)\b/;
const measure = async <T>(fn: () => Promise<T>) => {
  raw = [];
  const result = await fn();
  const sql = raw.filter((q) => !ENVELOPE.test(q));
  return { result, sql, begins: raw.filter((q) => q.startsWith("BEGIN")).length };
};

beforeEach(async () => {
  await resetDb();
  await seedDatabase(testPrisma, ADMIN);
});
afterAll(async () => {
  await counted.$disconnect();
  await testPrisma.$disconnect();
});

describe("getUserAccess (roda em TODA requisição autenticada)", () => {
  it("1 query só, com o mesmo resultado para admin, grupo comum, sem grupo, inativo e inexistente", async () => {
    const admin = await testPrisma.user.findUniqueOrThrow({ where: { email: ADMIN.email } });
    const caixa = await createTestUser({ email: "caixa@t.local", groupKey: "CAIXA", permissions: [PERMISSIONS.CLIENTES_VER, PERMISSIONS.ORDENS_SERVICO_VER] });
    const semGrupo = await createTestUser({ email: "solto@t.local" });
    const inativo = await createTestUser({ email: "off@t.local", groupKey: "CAIXA", active: false });

    const a = await measure(() => getUserAccess(counted, admin.id));
    expect(a.sql).toHaveLength(1);
    expect(a.result).toMatchObject({ active: true, role: { key: "ADMIN" }, group: { isSystem: true } });
    expect(a.result.permissions).toEqual([...ALL_PERMISSIONS].sort());

    const c = await measure(() => getUserAccess(counted, caixa));
    expect(c.sql).toHaveLength(1);
    const role = await testPrisma.role.findUniqueOrThrow({ where: { key: "CAIXA" } });
    expect(c.result).toEqual({
      active: true,
      group: { id: role.id, name: role.name, isSystem: false },
      role: { key: "CAIXA", name: role.name },
      permissions: [PERMISSIONS.CLIENTES_VER, PERMISSIONS.ORDENS_SERVICO_VER].sort(),
    });

    expect(await getUserAccess(counted, semGrupo)).toEqual({ active: true, group: null, role: null, permissions: [] });
    expect((await getUserAccess(counted, inativo)).active).toBe(false);
    expect(await getUserAccess(counted, randomUUID())).toEqual({ active: false, group: null, role: null, permissions: [] });
  });
});

describe("listagens: sem transação explícita e com o mínimo de queries", () => {
  /** count + página como 2 operações independentes (sem $transaction juntando as duas). */
  const noTx = (m: { sql: string[]; begins: number }) => expect(m.begins).toBe(2);

  it("usuários e grupos: sem transação explícita", async () => {
    const u = await measure(() => listUsers(counted, { page: 1, pageSize: 20 }));
    noTx(u);
    expect(u.result.meta.total).toBe(1);
    const g = await measure(() => listGroups(counted, { page: 1, pageSize: 20, search: undefined }));
    noTx(g);
    expect(g.result.meta.total).toBe(1);
  });
});
