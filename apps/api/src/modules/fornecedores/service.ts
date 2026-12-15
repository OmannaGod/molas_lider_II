import type { Prisma, PrismaClient } from "@prisma/client";
import {
  ERROR_CODES,
  onlyDigits,
  type CreateFornecedorData,
  type Fornecedor,
  type FornecedorListResponse,
  type UpdateFornecedorData,
  type listFornecedoresQuerySchema,
} from "@molas/shared";
import type { z } from "zod";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { pageArgs, pageMeta } from "../../lib/pagination";

type ListQuery = z.output<typeof listFornecedoresQuerySchema>;
type Row = Prisma.FornecedorGetPayload<object>;

const notFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Fornecedor não encontrado");
const cnpjInUse = () =>
  new AppError(409, ERROR_CODES.CNPJ_IN_USE, "Já existe fornecedor com esse CNPJ", [
    { path: "cnpj", message: "Já existe fornecedor com esse CNPJ" },
  ]);

function toFornecedor(r: Row): Fornecedor {
  const { createdAt, updatedAt, ...rest } = r;
  return { ...rest, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() };
}

async function assertCnpjLivre(prisma: PrismaClient, cnpj: string | null | undefined, exceptId?: string) {
  if (!cnpj) return;
  const other = await prisma.fornecedor.findUnique({ where: { cnpj }, select: { id: true } });
  if (other && other.id !== exceptId) throw cnpjInUse();
}

/** Corrida entre a checagem e a escrita: a unique do banco também vira 409 CNPJ_IN_USE. */
async function withCnpj<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") throw cnpjInUse();
    throw e;
  }
}

export async function listFornecedores(prisma: PrismaClient, q: ListQuery): Promise<FornecedorListResponse> {
  const or: Prisma.FornecedorWhereInput[] = [];
  if (q.search) {
    const text = escapeLike(q.search);
    or.push({ razaoSocial: { contains: text, mode: "insensitive" } }, { nomeFantasia: { contains: text, mode: "insensitive" } });
    const digits = onlyDigits(q.search);
    if (digits.length >= 3) or.push({ cnpj: { contains: digits } });
  }
  const where: Prisma.FornecedorWhereInput = {
    ...(q.cidade ? { cidade: { contains: escapeLike(q.cidade), mode: "insensitive" } } : {}),
    ...(or.length ? { OR: or } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.fornecedor.count({ where }),
    prisma.fornecedor.findMany({ where, orderBy: [{ razaoSocial: "asc" }, { id: "asc" }], ...pageArgs(q) }),
  ]);
  return { data: rows.map(toFornecedor), meta: pageMeta(q.page, q.pageSize, total) };
}

export async function getFornecedor(prisma: PrismaClient, id: string): Promise<Fornecedor> {
  const row = await prisma.fornecedor.findUnique({ where: { id } });
  if (!row) throw notFound();
  return toFornecedor(row);
}

export async function createFornecedor(prisma: PrismaClient, data: CreateFornecedorData): Promise<Fornecedor> {
  await assertCnpjLivre(prisma, data.cnpj);
  return toFornecedor(await withCnpj(() => prisma.fornecedor.create({ data })));
}

export async function updateFornecedor(prisma: PrismaClient, id: string, patch: UpdateFornecedorData): Promise<Fornecedor> {
  const current = await prisma.fornecedor.findUnique({ where: { id }, select: { id: true } });
  if (!current) throw notFound();
  await assertCnpjLivre(prisma, patch.cnpj, id);
  return toFornecedor(await withCnpj(() => prisma.fornecedor.update({ where: { id }, data: patch })));
}

/** Exclusão física (sem vínculos por enquanto; compras de material ficam para outra etapa). */
export async function deleteFornecedor(prisma: PrismaClient, id: string): Promise<void> {
  const { count } = await prisma.fornecedor.deleteMany({ where: { id } });
  if (count === 0) throw notFound();
}
