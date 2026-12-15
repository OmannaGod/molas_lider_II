import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { hashPassword } from "better-auth/crypto";
import type { PrismaClient } from "@prisma/client";
import { buildApp } from "../src/app";
import { parseEnv, type Env } from "../src/config/env";
import { createPrisma } from "../src/lib/prisma";

export const ADMIN = { name: "Admin Teste", email: "admin@teste.local", password: "SenhaForte#123" };

export function testEnv(overrides: Partial<Record<keyof Env, string>> = {}): Env {
  return parseEnv({ ...process.env, ...overrides });
}

export const testPrisma: PrismaClient = createPrisma(testEnv());

/** Apaga todos os dados (ordem respeita FKs). */
export async function resetDb(prisma: PrismaClient = testPrisma): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "login_attempt", "login_lock", "os_pendencia", "os_pagamento", "os_material", "os_servico", "os_funcionario", "fornecedor", "documento", "ordem_servico", "doc_tipo", "colaborador", "veiculo", "cliente", "session", "account", "verification", "role_permission", "user", "permission", "role" RESTART IDENTITY CASCADE',
  );
}

export async function makeApp(): Promise<FastifyInstance> {
  const app = await buildApp({ env: testEnv(), prisma: testPrisma });
  await app.ready();
  return app;
}

export async function signIn(app: FastifyInstance, email: string, password: string) {
  return app.inject({
    method: "POST",
    url: "/api/auth/sign-in/email",
    headers: { origin: testEnv().WEB_URL, "content-type": "application/json" },
    payload: { email, password },
  });
}

/** Extrai "nome=valor" dos set-cookie para reenviar no header Cookie. */
export function cookieHeader(res: { headers: Record<string, unknown> }): string {
  const raw = res.headers["set-cookie"];
  const list = Array.isArray(raw) ? raw : raw ? [String(raw)] : [];
  return list.map((c: string) => c.split(";")[0]).join("; ");
}

export const TEST_PASSWORD = "SenhaForte#123";

/** Cria usuário com credencial (hash do Better Auth). groupKey null/omitido = sem grupo. */
export async function createTestUser(opts: {
  email: string;
  name?: string;
  groupKey?: string | null;
  permissions?: string[];
  active?: boolean;
}): Promise<string> {
  let roleId: string | null = null;
  if (opts.groupKey) {
    const role = await testPrisma.role.upsert({
      where: { key: opts.groupKey },
      update: {},
      create: { key: opts.groupKey, name: opts.groupKey },
    });
    roleId = role.id;
    for (const key of opts.permissions ?? []) {
      const perm = await testPrisma.permission.upsert({ where: { key }, update: {}, create: { key, description: key } });
      await testPrisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId, permissionId: perm.id } },
        update: {},
        create: { roleId, permissionId: perm.id },
      });
    }
  }
  const id = randomUUID();
  await testPrisma.user.create({
    data: { id, name: opts.name ?? opts.email, email: opts.email, emailVerified: true, roleId, active: opts.active ?? true },
  });
  await testPrisma.account.create({
    data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(TEST_PASSWORD) },
  });
  return id;
}

export async function loginAs(app: FastifyInstance, email: string, password = TEST_PASSWORD): Promise<string> {
  const res = await signIn(app, email, password);
  if (res.statusCode !== 200) throw new Error(`login falhou para ${email}: ${res.statusCode} ${res.body}`);
  return cookieHeader(res);
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** Atalho de inject com cookie e JSON opcionais. */
export function call(app: FastifyInstance, method: Method, url: string, cookie?: string, payload?: unknown) {
  return app.inject({
    method,
    url,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(payload !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(payload !== undefined ? { payload: payload as object } : {}),
  });
}
