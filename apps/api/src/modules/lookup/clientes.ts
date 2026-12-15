import { Prisma, type PrismaClient } from "@prisma/client";
import { ERROR_CODES, onlyDigits } from "@molas/shared";
import { toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";

const clienteNotFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Cliente não encontrado");

async function assertCliente(prisma: PrismaClient, id: string) {
  if (!(await prisma.cliente.findUnique({ where: { id }, select: { id: true } }))) throw clienteNotFound();
}

/** Clientes para seleção: id, nome, documento e placas. Busca em nome, razão social, documento (dígitos) e placa. */
export async function lookupClientes(prisma: PrismaClient, q: string | undefined, limit: number) {
  const or: Prisma.ClienteWhereInput[] = [];
  if (q) {
    const text = escapeLike(q);
    or.push({ nome: { contains: text, mode: "insensitive" } }, { razaoSocial: { contains: text, mode: "insensitive" } });
    const digits = onlyDigits(q);
    if (digits.length >= 3) or.push({ documento: { contains: digits } });
    const placa = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (placa.length >= 3) or.push({ veiculos: { some: { placa: { contains: placa } } } });
  }
  const rows = await prisma.cliente.findMany({
    where: or.length ? { OR: or } : {},
    select: { id: true, nome: true, tipo: true, documento: true, veiculos: { select: { placa: true }, orderBy: { placa: "asc" } } },
    orderBy: [{ nome: "asc" }, { id: "asc" }],
    take: limit,
  });
  return { data: rows.map(({ veiculos, ...c }) => ({ ...c, placas: veiculos.map((v) => v.placa) })) };
}

export async function lookupVeiculos(prisma: PrismaClient, clienteId: string) {
  const [, data] = await Promise.all([
    assertCliente(prisma, clienteId),
    prisma.veiculo.findMany({
      where: { clienteId },
      select: { id: true, modelo: true, placa: true },
      orderBy: [{ modelo: "asc" }, { placa: "asc" }],
    }),
  ]);
  return { data };
}

/** OS do cliente (para vincular documento): busca por número (texto, contém) ou placa (cadastrada ou digitada). */
export async function lookupOsDoCliente(prisma: PrismaClient, clienteId: string, q: string | undefined, limit: number) {
  await assertCliente(prisma, clienteId);
  const or: Prisma.OrdemServicoWhereInput[] = [];
  if (q) {
    const digits = q.replace(/\D/g, "");
    if (digits && digits === q.trim()) {
      const rows = await prisma.$queryRaw<{ numero: number }[]>(Prisma.sql`
        SELECT "numero" FROM "ordem_servico" WHERE "clienteId" = ${clienteId} AND "numero"::text LIKE ${`%${digits}%`}`);
      or.push({ numero: { in: rows.map((r) => r.numero) } });
    }
    const placa = escapeLike(q.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    if (placa.length >= 3) or.push({ placa: { contains: placa } }, { veiculo: { placa: { contains: placa } } });
    if (or.length === 0) return { data: [] };
  }
  const rows = await prisma.ordemServico.findMany({
    where: { clienteId, ...(or.length ? { OR: or } : {}) },
    select: { numero: true, data: true, tipo: true, placa: true, modelo: true, veiculo: { select: { placa: true, modelo: true } } },
    orderBy: { numero: "desc" },
    take: limit,
  });
  return { data: rows.map((r) => ({ numero: r.numero, data: toIsoDate(r.data), tipo: r.tipo, placa: r.veiculo?.placa ?? r.placa, modelo: r.veiculo?.modelo ?? r.modelo })) };
}
