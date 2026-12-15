import type { FastifyBaseLogger } from "fastify";
import type { PrismaClient } from "@prisma/client";
import { ERROR_CODES } from "@molas/shared";
import type { Env } from "../../config/env";
import { AppError } from "../../lib/errors";

export type LoginGuardConfig = Pick<
  Env,
  | "LOGIN_IP_MAX_ATTEMPTS"
  | "LOGIN_IP_WINDOW_MINUTES"
  | "LOGIN_ACCOUNT_MAX_FAILURES"
  | "LOGIN_LOCK_BASE_MINUTES"
  | "LOGIN_LOCK_MAX_MINUTES"
>;

export type LoginOutcome = "success" | "failed" | "other";

export interface LoginReservation {
  attemptId: bigint;
  ip: string;
  email: string;
}

const MINUTE = 60_000;
/** Tentativas mais antigas que isso são apagadas (o limite por IP só olha a janela). */
const ATTEMPT_RETENTION_MS = 24 * 60 * MINUTE;
/** Limite de tamanho do e-mail gravado (RFC 5321). */
const MAX_EMAIL_LENGTH = 254;

export const normalizeLoginEmail = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase().slice(0, MAX_EMAIL_LENGTH) : "";

/** 429 genérico (não revela se o e-mail existe), com Retry-After em segundos. */
function tooMany(until: Date): AppError {
  const seconds = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000));
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return new AppError(
    429,
    ERROR_CODES.RATE_LIMITED,
    `Muitas tentativas. Tente novamente em ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
    undefined,
    { "Retry-After": String(seconds) },
  );
}

/**
 * Bloqueia a conta (se ainda não estiver bloqueada). Condicional no banco: com requisições
 * concorrentes, só uma aplica o bloqueio e o lockCount sobe uma vez só.
 */
async function applyLock(
  prisma: PrismaClient,
  cfg: LoginGuardConfig,
  log: FastifyBaseLogger,
  ip: string,
  email: string,
): Promise<Date> {
  const row = await prisma.loginLock.findUnique({ where: { email } });
  const now = new Date();
  if (row?.lockedUntil && row.lockedUntil > now) return row.lockedUntil;

  const lockCount = (row?.lockCount ?? 0) + 1;
  const minutes = Math.min(cfg.LOGIN_LOCK_BASE_MINUTES * 2 ** (lockCount - 1), cfg.LOGIN_LOCK_MAX_MINUTES);
  const lockedUntil = new Date(now.getTime() + minutes * MINUTE);
  const { count } = await prisma.loginLock.updateMany({
    where: { email, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    data: { failures: 0, lockCount, lockedUntil },
  });
  if (count > 0) {
    log.warn({ ip, email, minutes, lockedUntil, lockCount }, "conta bloqueada por excesso de falhas de login");
    return lockedUntil;
  }
  // outra requisição bloqueou primeiro
  const current = await prisma.loginLock.findUnique({ where: { email } });
  return current?.lockedUntil ?? lockedUntil;
}

/**
 * ANTES de repassar ao Better Auth. Reserva a tentativa de forma atômica (rajadas paralelas
 * não passam do limite): grava a tentativa e só depois conta a janela do IP; incrementa o
 * contador da conta e recusa quem passar do máximo.
 */
export async function reserveLogin(
  prisma: PrismaClient,
  cfg: LoginGuardConfig,
  log: FastifyBaseLogger,
  ip: string,
  email: string,
): Promise<LoginReservation> {
  const now = Date.now();

  if (email) {
    const lock = await prisma.loginLock.findUnique({ where: { email } });
    if (lock?.lockedUntil && lock.lockedUntil.getTime() > now) {
      log.warn({ ip, email, lockedUntil: lock.lockedUntil }, "login barrado: conta em bloqueio");
      throw tooMany(lock.lockedUntil);
    }
  }

  // 1) limite por IP: a k-ésima tentativa gravada sempre conta >= k
  const attempt = await prisma.loginAttempt.create({ data: { ip, email, success: false } });
  const windowStart = new Date(now - cfg.LOGIN_IP_WINDOW_MINUTES * MINUTE);
  const inWindow = await prisma.loginAttempt.count({ where: { ip, createdAt: { gte: windowStart } } });
  if (inWindow > cfg.LOGIN_IP_MAX_ATTEMPTS) {
    const oldest = await prisma.loginAttempt.findFirst({
      where: { ip, createdAt: { gte: windowStart } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });
    const until = new Date((oldest?.createdAt.getTime() ?? now) + cfg.LOGIN_IP_WINDOW_MINUTES * MINUTE);
    log.warn({ ip, email, until }, "login barrado: limite por IP");
    throw tooMany(until);
  }

  // 2) por conta: reserva atômica no contador de falhas
  if (email) {
    const row = await prisma.loginLock.upsert({
      where: { email },
      create: { email, failures: 1 },
      update: { failures: { increment: 1 } },
    });
    // Bloqueio aplicado por outra requisição entre a checagem acima e esta reserva (rajada): o applyLock zera
    // `failures`, então o contador sozinho deixaria passar. A linha devolvida pelo upsert é a fonte da verdade;
    // devolve a reserva para a falha não acumular para depois do bloqueio.
    if (row.lockedUntil && row.lockedUntil.getTime() > Date.now()) {
      await prisma.loginLock.updateMany({ where: { email, failures: { gt: 0 } }, data: { failures: { decrement: 1 } } });
      log.warn({ ip, email, lockedUntil: row.lockedUntil }, "login barrado: conta em bloqueio");
      throw tooMany(row.lockedUntil);
    }
    if (row.failures > cfg.LOGIN_ACCOUNT_MAX_FAILURES) {
      throw tooMany(await applyLock(prisma, cfg, log, ip, email));
    }
  }

  return { attemptId: attempt.id, ip, email };
}

/** DEPOIS da resposta do Better Auth (e antes de responder ao cliente). Sempre chamar, inclusive em erro. */
export async function finishLogin(
  prisma: PrismaClient,
  cfg: LoginGuardConfig,
  log: FastifyBaseLogger,
  r: LoginReservation,
  outcome: LoginOutcome,
): Promise<void> {
  if (outcome === "success") {
    await prisma.loginAttempt.update({ where: { id: r.attemptId }, data: { success: true } });
  }
  // poda oportunista (índice em createdAt)
  await prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - ATTEMPT_RETENTION_MS) } } });

  if (!r.email) return;
  if (outcome === "success") {
    await prisma.loginLock.deleteMany({ where: { email: r.email } });
    return;
  }
  if (outcome === "other") {
    // não foi falha de senha (ex.: 400, 403 inativo, erro): devolve a reserva
    await prisma.loginLock.updateMany({ where: { email: r.email, failures: { gt: 0 } }, data: { failures: { decrement: 1 } } });
    return;
  }

  const row = await prisma.loginLock.findUnique({ where: { email: r.email } });
  log.warn({ ip: r.ip, email: r.email, failures: row?.failures }, "login falhou: credenciais inválidas");
  if (row && row.failures >= cfg.LOGIN_ACCOUNT_MAX_FAILURES) await applyLock(prisma, cfg, log, r.ip, r.email);
}

/** Desbloqueio manual (admin trocou a senha, ou script de recuperação). */
export async function clearLoginLock(prisma: PrismaClient, email: string): Promise<number> {
  const { count } = await prisma.loginLock.deleteMany({ where: { email: normalizeLoginEmail(email) } });
  return count;
}
