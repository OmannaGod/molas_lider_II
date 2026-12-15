import { Prisma, type PrismaClient } from "@prisma/client";
import {
  ERROR_CODES,
  todaySP,
  type Cobranca,
  type CobrancaGrafico,
  type CobrancaListResponse,
  type listCobrancasQuerySchema,
} from "@molas/shared";
import type { z } from "zod";
import { fromIsoDate, periodRange, toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { pageArgs, pageMeta } from "../../lib/pagination";
import { setPagamentoStatus } from "../ordens-servico/itens";
import { statusDe } from "../ordens-servico/service";

type ListQuery = z.output<typeof listCobrancasQuerySchema>;

const include = {
  ordemServico: {
    select: {
      numero: true,
      nf: true,
      nfs: true,
      placa: true,
      modelo: true,
      data: true,
      cliente: { select: { id: true, nome: true } },
      veiculo: { select: { placa: true, modelo: true } },
    },
  },
} satisfies Prisma.OsPagamentoInclude;
type Row = Prisma.OsPagamentoGetPayload<{ include: typeof include }>;

function toCobranca(p: Row, hoje: string): Cobranca {
  const os = p.ordemServico;
  return {
    pagamentoId: p.id,
    osNumero: os.numero,
    nf: os.nf,
    nfs: os.nfs,
    placa: os.veiculo?.placa ?? os.placa,
    modelo: os.veiculo?.modelo ?? os.modelo,
    cliente: os.cliente,
    dataOs: toIsoDate(os.data),
    tipo: p.tipo as Cobranca["tipo"],
    parcelaNumero: p.parcelaNumero,
    parcelaTotal: p.parcelaTotal,
    vencimento: p.vencimento ? toIsoDate(p.vencimento) : null,
    valor: p.valor.toNumber(),
    status: statusDe(p, hoje),
    pagoEm: p.pagoEm ? toIsoDate(p.pagoEm) : null,
  };
}

/** Cobrança = parcela de boleto/pix parcelado de OS de serviço (pix à vista e dinheiro já entram pagos e ficam fora). */
const base = (tipo: "BOLETO" | "PIX"): Prisma.OsPagamentoWhereInput => ({ tipo, aVista: false, ordemServico: { tipo: "SERVICO" } });

function statusWhere(status: "PENDENTE" | "PAGO" | "VENCIDO", hoje: Date): Prisma.OsPagamentoWhereInput {
  if (status === "PAGO") return { status: "PAGO" };
  if (status === "VENCIDO") return { status: "PENDENTE", vencimento: { lt: hoje } };
  return { status: "PENDENTE", OR: [{ vencimento: null }, { vencimento: { gte: hoje } }] };
}

/** Números de OS de serviço cujo texto contém `trecho` (o Prisma não faz contains em inteiro). */
async function numerosContendo(prisma: PrismaClient, trecho: string): Promise<number[]> {
  const rows = await prisma.$queryRaw<{ numero: number }[]>(Prisma.sql`
    SELECT "numero" FROM "ordem_servico" WHERE "tipo" = 'SERVICO' AND "numero"::text LIKE ${`%${trecho}%`}`);
  return rows.map((r) => r.numero);
}

function filtros(q: ListQuery, numerosOs?: number[]): Prisma.OsPagamentoWhereInput[] {
  const and: Prisma.OsPagamentoWhereInput[] = [base(q.tipo)];
  const os: Prisma.OrdemServicoWhereInput[] = [];
  if (numerosOs) os.push({ numero: { in: numerosOs } });
  if (q.nf) os.push({ nf: { contains: escapeLike(q.nf), mode: "insensitive" } });
  if (q.nfs) os.push({ nfs: { contains: escapeLike(q.nfs), mode: "insensitive" } });
  if (q.placa) {
    const placa = escapeLike(q.placa.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    if (placa) os.push({ OR: [{ placa: { contains: placa } }, { veiculo: { placa: { contains: placa } } }] });
  }
  if (q.cliente) os.push({ cliente: { nome: { contains: escapeLike(q.cliente), mode: "insensitive" } } });
  if (os.length) and.push({ ordemServico: { AND: os } });
  // período sobre o vencimento; sem vencimento, a data da OS
  const range = periodRange(q.ano, q.mes);
  if (range) and.push({ OR: [{ vencimento: range }, { vencimento: null, ordemServico: { data: range } }] });
  return and;
}

export async function listCobrancas(prisma: PrismaClient, q: ListQuery): Promise<CobrancaListResponse> {
  const hoje = todaySP();
  const hojeDate = fromIsoDate(hoje);
  // `os` só tem dígitos (validado no schema), então não há curinga a escapar
  const semStatus = filtros(q, q.os ? await numerosContendo(prisma, q.os) : undefined);
  const where: Prisma.OsPagamentoWhereInput = { AND: q.status ? [...semStatus, statusWhere(q.status, hojeDate)] : semStatus };
  const soma = (s: "PENDENTE" | "PAGO" | "VENCIDO") =>
    prisma.osPagamento.aggregate({ where: { AND: [...semStatus, statusWhere(s, hojeDate)] }, _sum: { valor: true } });
  const [total, rows, pendente, vencido, pago] = await Promise.all([
    prisma.osPagamento.count({ where }),
    prisma.osPagamento.findMany({
      where,
      include,
      orderBy: [{ vencimento: { sort: "asc", nulls: "last" } }, { osNumero: "desc" }, { parcelaNumero: "asc" }, { id: "asc" }],
      ...pageArgs(q),
    }),
    soma("PENDENTE"),
    soma("VENCIDO"),
    soma("PAGO"),
  ]);
  const v = (a: { _sum: { valor: Prisma.Decimal | null } }) => a._sum.valor?.toNumber() ?? 0;
  return {
    data: rows.map((r) => toCobranca(r, hoje)),
    meta: pageMeta(q.page, q.pageSize, total),
    resumo: { pendente: v(pendente), vencido: v(vencido), pago: v(pago) },
  };
}

export async function setCobrancaStatus(prisma: PrismaClient, id: string, status: "PAGO" | "PENDENTE"): Promise<Cobranca> {
  await setPagamentoStatus(prisma, id, status, { somenteCobranca: true });
  const row = await prisma.osPagamento.findUnique({ where: { id }, include });
  if (!row) throw new AppError(404, ERROR_CODES.NOT_FOUND, "Pagamento não encontrado");
  return toCobranca(row, todaySP());
}

interface GraficoRow {
  mes: number;
  pago: Prisma.Decimal | null;
  vencido: Prisma.Decimal | null;
  pendente: Prisma.Decimal | null;
}

/** Por mês de vencimento do ano (parcelas sem vencimento ficam fora). Sempre 12 meses. */
export async function graficoCobrancas(prisma: PrismaClient, ano: number, tipo: "BOLETO" | "PIX"): Promise<CobrancaGrafico> {
  const hoje = fromIsoDate(todaySP());
  const rows = await prisma.$queryRaw<GraficoRow[]>(Prisma.sql`
    SELECT EXTRACT(MONTH FROM p."vencimento")::int AS mes,
           SUM(p."valor") FILTER (WHERE p."status" = 'PAGO') AS pago,
           SUM(p."valor") FILTER (WHERE p."status" = 'PENDENTE' AND p."vencimento" < ${hoje}::date) AS vencido,
           SUM(p."valor") FILTER (WHERE p."status" = 'PENDENTE' AND p."vencimento" >= ${hoje}::date) AS pendente
      FROM "os_pagamento" p
      JOIN "ordem_servico" o ON o."numero" = p."osNumero"
     WHERE p."tipo" = ${tipo}::"TipoPagamento"
       AND p."aVista" = false
       AND o."tipo" = 'SERVICO'
       AND p."vencimento" >= ${new Date(Date.UTC(ano, 0, 1))}::date
       AND p."vencimento" <  ${new Date(Date.UTC(ano + 1, 0, 1))}::date
     GROUP BY 1`);
  const byMes = new Map(rows.map((r) => [r.mes, r]));
  const n = (d: Prisma.Decimal | null | undefined) => (d ? d.toNumber() : 0);
  return {
    data: Array.from({ length: 12 }, (_, i) => {
      const r = byMes.get(i + 1);
      return { mes: i + 1, pendente: n(r?.pendente), vencido: n(r?.vencido), pago: n(r?.pago) };
    }),
  };
}
