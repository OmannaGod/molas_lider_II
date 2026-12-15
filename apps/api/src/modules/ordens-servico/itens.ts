import type { PrismaClient } from "@prisma/client";
import {
  ERROR_CODES,
  parcelasValores,
  todaySP,
  valorLiquido,
  type OsDetail,
  type createPagamentoSchema,
} from "@molas/shared";
import type { z } from "zod";
import { fromIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { itemTotal } from "../../lib/money";
import { getOs, osNotFound, recalcTotais } from "./service";

const notFound = (what: string) => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} não encontrado`);

async function assertOs(prisma: PrismaClient, numero: number) {
  const os = await prisma.ordemServico.findUnique({ where: { numero }, select: { numero: true } });
  if (!os) throw osNotFound();
}

// ---------- serviços e materiais ----------

type ItemKind = "servico" | "material";
interface ItemInput {
  quantidade?: number;
  descricao?: string;
  valorUnitario?: number;
  solda?: boolean;
}

export async function addItem(prisma: PrismaClient, kind: ItemKind, numero: number, input: Required<Omit<ItemInput, "solda">> & { solda?: boolean }): Promise<OsDetail> {
  await assertOs(prisma, numero);
  const valorTotal = itemTotal(input.quantidade, input.valorUnitario);
  await prisma.$transaction(async (tx) => {
    const base = { osNumero: numero, quantidade: input.quantidade, descricao: input.descricao, valorUnitario: input.valorUnitario, valorTotal };
    if (kind === "servico") await tx.osServico.create({ data: { ...base, solda: input.solda ?? false } });
    else await tx.osMaterial.create({ data: base });
    await recalcTotais(tx, numero);
  });
  return getOs(prisma, numero);
}

export async function updateItem(prisma: PrismaClient, kind: ItemKind, numero: number, id: string, patch: ItemInput): Promise<OsDetail> {
  await prisma.$transaction(async (tx) => {
    const cur =
      kind === "servico"
        ? await tx.osServico.findFirst({ where: { id, osNumero: numero } })
        : await tx.osMaterial.findFirst({ where: { id, osNumero: numero } });
    if (!cur) throw notFound(kind === "servico" ? "Serviço" : "Material");
    const quantidade = patch.quantidade ?? cur.quantidade.toNumber();
    const valorUnitario = patch.valorUnitario ?? cur.valorUnitario.toNumber();
    const data = {
      ...(patch.descricao !== undefined ? { descricao: patch.descricao } : {}),
      quantidade,
      valorUnitario,
      valorTotal: itemTotal(quantidade, valorUnitario),
    };
    if (kind === "servico") await tx.osServico.update({ where: { id }, data: { ...data, ...(patch.solda !== undefined ? { solda: patch.solda } : {}) } });
    else await tx.osMaterial.update({ where: { id }, data });
    await recalcTotais(tx, numero);
  });
  return getOs(prisma, numero);
}

export async function deleteItem(prisma: PrismaClient, kind: ItemKind, numero: number, id: string): Promise<OsDetail> {
  await prisma.$transaction(async (tx) => {
    const { count } =
      kind === "servico"
        ? await tx.osServico.deleteMany({ where: { id, osNumero: numero } })
        : await tx.osMaterial.deleteMany({ where: { id, osNumero: numero } });
    if (count === 0) throw notFound(kind === "servico" ? "Serviço" : "Material");
    await recalcTotais(tx, numero);
  });
  return getOs(prisma, numero);
}

// ---------- pagamentos ----------

type PagamentoInput = z.output<typeof createPagamentoSchema>;

/** Linhas conforme a forma (tabela do postomolas): ver createPagamentoSchema. */
export function pagamentoRows(numero: number, p: PagamentoInput, hoje = todaySP()) {
  const base = { osNumero: numero, tipo: p.tipo };
  if (p.tipo === "DINHEIRO" || (p.tipo === "PIX" && !p.parcelado)) {
    return [{ ...base, aVista: true, valor: p.valor, valorLiquido: p.valor, status: "PAGO" as const, pagoEm: fromIsoDate(hoje) }];
  }
  if (p.tipo === "BOLETO" || p.tipo === "PIX") {
    const n = p.parcelas ?? 1;
    return parcelasValores(p.valor, n).map((v, i) => ({
      ...base,
      parcelaNumero: i + 1,
      parcelaTotal: n,
      vencimento: p.vencimentos?.[i] ? fromIsoDate(p.vencimentos[i]!) : null,
      valor: v,
      valorLiquido: v,
    }));
  }
  const taxa = p.taxaPercentual ?? 0;
  return [
    {
      ...base,
      parcelaTotal: p.tipo === "CREDITO" ? (p.parcelasCredito ?? 1) : 1,
      taxaPercentual: taxa,
      valor: p.valor,
      valorLiquido: valorLiquido(p.valor, taxa),
    },
  ];
}

export async function addPagamento(prisma: PrismaClient, numero: number, p: PagamentoInput): Promise<OsDetail> {
  await assertOs(prisma, numero);
  await prisma.osPagamento.createMany({ data: pagamentoRows(numero, p) });
  return getOs(prisma, numero);
}

/** Marca pago (grava pagoEm = hoje em SP) ou pendente. `osNumero` restringe à OS (rota da OS). */
export async function setPagamentoStatus(
  prisma: PrismaClient,
  id: string,
  status: "PAGO" | "PENDENTE",
  scope: { osNumero?: number; somenteCobranca?: boolean } = {},
) {
  const where = {
    id,
    ...(scope.osNumero !== undefined ? { osNumero: scope.osNumero } : {}),
    ...(scope.somenteCobranca ? { aVista: false, tipo: { in: ["BOLETO", "PIX"] as ("BOLETO" | "PIX")[] }, ordemServico: { tipo: "SERVICO" as const } } : {}),
  };
  const { count } = await prisma.osPagamento.updateMany({
    where,
    data: { status, pagoEm: status === "PAGO" ? fromIsoDate(todaySP()) : null },
  });
  if (count === 0) throw notFound("Pagamento");
}

export async function deletePagamento(prisma: PrismaClient, numero: number, id: string): Promise<OsDetail> {
  const { count } = await prisma.osPagamento.deleteMany({ where: { id, osNumero: numero } });
  if (count === 0) throw notFound("Pagamento");
  return getOs(prisma, numero);
}

// ---------- pendências ----------

export async function addPendencia(prisma: PrismaClient, numero: number, p: { descricao: string; dataRetorno: string }): Promise<OsDetail> {
  await assertOs(prisma, numero);
  await prisma.osPendencia.create({ data: { osNumero: numero, descricao: p.descricao, dataRetorno: fromIsoDate(p.dataRetorno) } });
  return getOs(prisma, numero);
}

export async function updatePendencia(
  prisma: PrismaClient,
  numero: number,
  id: string,
  p: { descricao?: string; dataRetorno?: string; status?: "PENDENTE" | "REALIZADO" },
): Promise<OsDetail> {
  const { count } = await prisma.osPendencia.updateMany({
    where: { id, osNumero: numero },
    data: {
      ...(p.descricao !== undefined ? { descricao: p.descricao } : {}),
      ...(p.dataRetorno ? { dataRetorno: fromIsoDate(p.dataRetorno) } : {}),
      ...(p.status ? { status: p.status } : {}),
    },
  });
  if (count === 0) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Pendência não encontrada");
  return getOs(prisma, numero);
}

export async function deletePendencia(prisma: PrismaClient, numero: number, id: string): Promise<OsDetail> {
  const { count } = await prisma.osPendencia.deleteMany({ where: { id, osNumero: numero } });
  if (count === 0) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Pendência não encontrada");
  return getOs(prisma, numero);
}
