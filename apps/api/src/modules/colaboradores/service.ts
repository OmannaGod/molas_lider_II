import type { Prisma, PrismaClient } from "@prisma/client";
import {
  ERROR_CODES,
  onlyDigits,
  type Colaborador,
  type ColaboradorListResponse,
  type ColaboradorOption,
  type CreateColaboradorData,
  type UpdateColaboradorData,
  type listColaboradoresQuerySchema,
} from "@molas/shared";
import type { z } from "zod";
import { fromIsoDate, toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { pageArgs, pageMeta } from "../../lib/pagination";

type ListQuery = z.output<typeof listColaboradoresQuerySchema>;
type Row = Prisma.ColaboradorGetPayload<object>;

export const colaboradorNotFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Colaborador não encontrado");

function toColaborador(r: Row): Colaborador {
  const { createdAt, updatedAt, dataNascimento, ...rest } = r;
  return {
    ...rest,
    dataNascimento: dataNascimento ? toIsoDate(dataNascimento) : null,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

/** dataNascimento "YYYY-MM-DD" -> Date; undefined fica fora do update. */
function toData<T extends { dataNascimento?: string | null }>(d: T) {
  const { dataNascimento, ...rest } = d;
  if (dataNascimento === undefined) return rest;
  return { ...rest, dataNascimento: dataNascimento === null ? null : fromIsoDate(dataNascimento) };
}

export async function listColaboradores(prisma: PrismaClient, q: ListQuery): Promise<ColaboradorListResponse> {
  const or: Prisma.ColaboradorWhereInput[] = [];
  if (q.search) {
    or.push({ nomeCompleto: { contains: escapeLike(q.search), mode: "insensitive" } });
    const digits = onlyDigits(q.search);
    if (digits.length >= 3) or.push({ cpf: { contains: digits } }, { celular: { contains: digits } }, { rg: { contains: digits } });
  }
  const where: Prisma.ColaboradorWhereInput = {
    ...(q.ativo !== undefined ? { ativo: q.ativo } : {}),
    ...(or.length ? { OR: or } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.colaborador.count({ where }),
    prisma.colaborador.findMany({ where, orderBy: [{ nomeCompleto: "asc" }, { id: "asc" }], ...pageArgs(q) }),
  ]);
  return { data: rows.map(toColaborador), meta: pageMeta(q.page, q.pageSize, total) };
}

/** Ativos por nome (seleção de funcionários na OS). */
export async function listColaboradoresAtivos(prisma: PrismaClient): Promise<{ data: ColaboradorOption[] }> {
  const data = await prisma.colaborador.findMany({
    where: { ativo: true },
    select: { id: true, nomeCompleto: true },
    orderBy: [{ nomeCompleto: "asc" }, { id: "asc" }],
  });
  return { data };
}

export async function getColaborador(prisma: PrismaClient, id: string): Promise<Colaborador> {
  const row = await prisma.colaborador.findUnique({ where: { id } });
  if (!row) throw colaboradorNotFound();
  return toColaborador(row);
}

export async function createColaborador(prisma: PrismaClient, data: CreateColaboradorData): Promise<Colaborador> {
  return toColaborador(await prisma.colaborador.create({ data: toData(data) }));
}

export async function updateColaborador(prisma: PrismaClient, id: string, patch: UpdateColaboradorData): Promise<Colaborador> {
  const { count } = await prisma.colaborador.updateMany({ where: { id }, data: toData(patch) });
  if (count === 0) throw colaboradorNotFound();
  return getColaborador(prisma, id);
}
