import type { Prisma, PrismaClient } from "@prisma/client";
import {
  ERROR_CODES,
  clienteRuleIssues,
  onlyDigits,
  type ClienteDetail,
  type ClienteListItem,
  type ClienteListResponse,
  type CreateClienteData,
  type UpdateClienteData,
  type Veiculo,
  type listClientesQuerySchema,
} from "@molas/shared";
import type { z } from "zod";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { pageArgs, pageMeta } from "../../lib/pagination";

type ListQuery = z.output<typeof listClientesQuerySchema>;
type ClienteRow = Prisma.ClienteGetPayload<object>;
type VeiculoRow = Prisma.VeiculoGetPayload<object>;

export const clienteNotFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Cliente não encontrado");

export const toVeiculo = (v: VeiculoRow): Veiculo => ({
  id: v.id,
  clienteId: v.clienteId,
  modelo: v.modelo,
  placa: v.placa,
  createdAt: v.createdAt.toISOString(),
});

function toCliente(c: ClienteRow) {
  const { createdAt, updatedAt, ...rest } = c;
  return { ...rest, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() };
}

/** Busca: nome/razão social (contém, sem caixa), documento (só dígitos) e placa de veículo (sem hífen). */
function searchWhere(search: string): Prisma.ClienteWhereInput {
  const text = escapeLike(search);
  const or: Prisma.ClienteWhereInput[] = [
    { nome: { contains: text, mode: "insensitive" } },
    { razaoSocial: { contains: text, mode: "insensitive" } },
  ];
  const digits = onlyDigits(search);
  if (digits.length >= 3) or.push({ documento: { contains: digits } });
  const placa = search.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (placa.length >= 3) or.push({ veiculos: { some: { placa: { contains: placa } } } });
  return { OR: or };
}

export async function listClientes(prisma: PrismaClient, q: ListQuery): Promise<ClienteListResponse> {
  const where: Prisma.ClienteWhereInput = {
    ...(q.tipo ? { tipo: q.tipo } : {}),
    ...(q.cidade ? { cidade: { contains: escapeLike(q.cidade), mode: "insensitive" } } : {}),
    ...(q.search ? searchWhere(q.search) : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.cliente.count({ where }),
    prisma.cliente.findMany({
      where,
      include: { _count: { select: { veiculos: true } } },
      orderBy: [{ nome: "asc" }, { id: "asc" }],
      ...pageArgs(q),
    }),
  ]);
  const data: ClienteListItem[] = rows.map(({ _count, ...c }) => ({ ...toCliente(c), veiculosCount: _count.veiculos }));
  return { data, meta: pageMeta(q.page, q.pageSize, total) };
}

export async function getCliente(prisma: PrismaClient, id: string): Promise<ClienteDetail> {
  const row = await prisma.cliente.findUnique({
    where: { id },
    include: { veiculos: { orderBy: [{ modelo: "asc" }, { placa: "asc" }] } },
  });
  if (!row) throw clienteNotFound();
  const { veiculos, ...c } = row;
  return { ...toCliente(c), veiculos: veiculos.map(toVeiculo) };
}

export async function createCliente(prisma: PrismaClient, data: CreateClienteData): Promise<ClienteDetail> {
  const row = await prisma.cliente.create({ data });
  return { ...toCliente(row), veiculos: [] };
}

/** PATCH: aplica sobre os valores atuais e confere as regras entre campos (tipo × razão social × documento). */
export async function updateCliente(prisma: PrismaClient, id: string, patch: UpdateClienteData): Promise<ClienteDetail> {
  const current = await prisma.cliente.findUnique({ where: { id } });
  if (!current) throw clienteNotFound();
  const merged = { ...current, ...patch };
  if (merged.tipo === "FISICA") patch = { ...patch, razaoSocial: null };
  const issues = clienteRuleIssues({ ...merged, razaoSocial: merged.tipo === "FISICA" ? null : merged.razaoSocial });
  if (issues.length > 0) throw new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", issues);
  await prisma.cliente.update({ where: { id }, data: patch });
  return getCliente(prisma, id);
}

const hasOs = () => new AppError(409, ERROR_CODES.CLIENTE_HAS_OS, "Cliente tem ordens de serviço; não pode ser excluído");
const isFkViolation = (e: unknown) => (e as { code?: string })?.code === "P2003";

/** Exclusão física; veículos e documentos vão junto (cascade). Com OS: 409 CLIENTE_HAS_OS. */
export async function deleteCliente(prisma: PrismaClient, id: string): Promise<void> {
  if (await prisma.ordemServico.findFirst({ where: { clienteId: id }, select: { numero: true } })) throw hasOs();
  try {
    const { count } = await prisma.cliente.deleteMany({ where: { id } });
    if (count === 0) throw clienteNotFound();
  } catch (e) {
    // OS criada entre a checagem e a exclusão (FK RESTRICT)
    if (isFkViolation(e)) throw hasOs();
    throw e;
  }
}

// ---------- veículos ----------

const veiculoNotFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Veículo não encontrado");
const placaInUse = () =>
  new AppError(409, ERROR_CODES.PLACA_IN_USE, "Placa já cadastrada", [{ path: "placa", message: "Placa já cadastrada" }]);

const isUniqueViolation = (e: unknown) =>
  typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

async function assertPlacaLivre(prisma: PrismaClient, placa: string, exceptId?: string) {
  const other = await prisma.veiculo.findUnique({ where: { placa }, select: { id: true } });
  if (other && other.id !== exceptId) throw placaInUse();
}

/** Corrida entre a checagem e a escrita: a unique do banco ainda vira 409 PLACA_IN_USE. */
async function withPlaca<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (isUniqueViolation(e)) throw placaInUse();
    throw e;
  }
}

async function assertCliente(prisma: PrismaClient, clienteId: string) {
  const c = await prisma.cliente.findUnique({ where: { id: clienteId }, select: { id: true } });
  if (!c) throw clienteNotFound();
}

export async function listVeiculos(prisma: PrismaClient, clienteId: string): Promise<{ data: Veiculo[] }> {
  const [cliente, rows] = await Promise.all([
    prisma.cliente.findUnique({ where: { id: clienteId }, select: { id: true } }),
    prisma.veiculo.findMany({ where: { clienteId }, orderBy: [{ modelo: "asc" }, { placa: "asc" }] }),
  ]);
  if (!cliente) throw clienteNotFound();
  return { data: rows.map(toVeiculo) };
}

export async function createVeiculo(
  prisma: PrismaClient,
  clienteId: string,
  data: { modelo: string; placa: string },
): Promise<Veiculo> {
  await assertCliente(prisma, clienteId);
  await assertPlacaLivre(prisma, data.placa);
  return toVeiculo(await withPlaca(() => prisma.veiculo.create({ data: { ...data, clienteId } })));
}

export async function updateVeiculo(
  prisma: PrismaClient,
  id: string,
  patch: { modelo?: string; placa?: string },
): Promise<Veiculo> {
  const current = await prisma.veiculo.findUnique({ where: { id }, select: { id: true } });
  if (!current) throw veiculoNotFound();
  if (patch.placa) await assertPlacaLivre(prisma, patch.placa, id);
  return toVeiculo(await withPlaca(() => prisma.veiculo.update({ where: { id }, data: patch })));
}

const veiculoHasOs = () => new AppError(409, ERROR_CODES.VEICULO_HAS_OS, "Veículo usado em ordens de serviço; não pode ser excluído");

export async function deleteVeiculo(prisma: PrismaClient, id: string): Promise<void> {
  if (await prisma.ordemServico.findFirst({ where: { veiculoId: id }, select: { numero: true } })) throw veiculoHasOs();
  try {
    const { count } = await prisma.veiculo.deleteMany({ where: { id } });
    if (count === 0) throw veiculoNotFound();
  } catch (e) {
    if (isFkViolation(e)) throw veiculoHasOs();
    throw e;
  }
}
