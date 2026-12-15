import { afterAll, describe, expect, it } from "vitest";
import { createPrisma } from "../src/lib/prisma";
import { parseEnv } from "../src/config/env";

const prisma = createPrisma(parseEnv(process.env));
afterAll(() => prisma.$disconnect());

describe("schema", () => {
  it("tabelas de auth e RBAC existem no banco de teste", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      select table_name from information_schema.tables where table_schema = 'public'`;
    const names = rows.map((r) => r.table_name);
    expect(names).toEqual(
      expect.arrayContaining(["user", "session", "account", "verification", "role", "permission", "role_permission"]),
    );
  });
});
