import { Prisma, type PrismaClient } from "@prisma/client";
import {
  ERROR_CODES,
  osCodigo,
  somaPagamentos,
  todaySP,
  type CreateOsData,
  type OsDetail,
  type OsListItem,
  type OsListResponse,
  type StatusPagamento,
  type TipoPagamento,
  type UpdateOsData,
  type listOsQuerySchema,
} from "@molas/shared";
import type { z } from "zod";
import { fromIsoDate, periodRange, toIsoDate } from "../../lib/dates";
import { AppError } from "../../lib/errors";
import { escapeLike } from "../../lib/like";
import { num, numOrNull } from "../../lib/money";
import { pageArgs, pageMeta } from "../../lib/pagination";

type ListQuery = z.output<typeof listOsQuerySchema>;
type Tx = Prisma.TransactionClient;
type Db = PrismaClient | Tx;

export const osNotFound = () => new AppError(404, ERROR_CODES.NOT_FOUND, "Ordem de serviço não encontrada");
const invalid = (path: string, message: string) => new AppError(400, ERROR_CODES.VALIDATION_ERROR, "Dados inválidos", [{ path, message }]);

// ---------- leitura ----------

const listInclude = {
  cliente: { select: { id: true, nome: true, documento: true } },
  veiculo: { select: { modelo: true, placa: true } },
  funcionarios: { select: { colaborador: { select: { id: true, nomeCompleto: true } } } },
  pagamentos: { select: { tipo: true, valor: true, valorLiquido: true } },
} satisfies Prisma.OrdemServicoInclude;
type ListRow = Prisma.OrdemServicoGetPayload<{ include: typeof listInclude }>;

const byNome = (a: { nomeCompleto: string }, b: { nomeCompleto: string }) => a.nomeCompleto.localeCompare(b.nomeCompleto, "pt-BR");

function totais(r: { totalServicos: Prisma.Decimal; totalMateriais: Prisma.Decimal; descontoValor: Prisma.Decimal }) {
  const totalServicos = num(r.totalServicos);
  const totalMateriais = num(r.totalMateriais);
  const totalGeral = Math.round((totalServicos + totalMateriais) * 100) / 100;
  const desconto = num(r.descontoValor);
  return { totalServicos, totalMateriais, totalGeral, desconto, totalComDesconto: Math.round((totalGeral - desconto) * 100) / 100 };
}

function toListItem(r: ListRow): OsListItem {
  return {
    numero: r.numero,
    codigo: osCodigo(r.numero, toIsoDate(r.data)),
    tipo: r.tipo,
    data: toIsoDate(r.data),
    cliente: r.cliente,
    funcionarios: r.funcionarios.map((f) => f.colaborador).sort(byNome),
    placa: r.veiculo?.placa ?? r.placa,
    modelo: r.veiculo?.modelo ?? r.modelo,
    nf: r.nf,
    nfs: r.nfs,
    vencimento: r.vencimento ? toIsoDate(r.vencimento) : null,
    ...totais(r),
    tiposPagamento: [...new Set(r.pagamentos.map((p) => p.tipo))].sort() as TipoPagamento[],
    totalPago: somaPagamentos(r.pagamentos.map((p) => ({ valor: num(p.valor), valorLiquido: numOrNull(p.valorLiquido) }))),
  };
}

/** PENDENTE com vencimento antes de hoje (São Paulo) vira VENCIDO. */
export function statusDe(p: { status: "PENDENTE" | "PAGO"; vencimento: Date | null }, hoje = todaySP()): StatusPagamento {
  if (p.status === "PAGO") return "PAGO";
  return p.vencimento && toIsoDate(p.vencimento) < hoje ? "VENCIDO" : "PENDENTE";
}

export function toPagamento(p: Prisma.OsPagamentoGetPayload<object>, hoje = todaySP()) {
  return {
    id: p.id,
    tipo: p.tipo,
    aVista: p.aVista,
    parcelaNumero: p.parcelaNumero,
    parcelaTotal: p.parcelaTotal,
    vencimento: p.vencimento ? toIsoDate(p.vencimento) : null,
    taxaPercentual: numOrNull(p.taxaPercentual),
    valor: num(p.valor),
    valorLiquido: num(p.valorLiquido),
    status: statusDe(p, hoje),
    pagoEm: p.pagoEm ? toIsoDate(p.pagoEm) : null,
    createdAt: p.createdAt.toISOString(),
  };
}

const item = (i: { id: string; quantidade: Prisma.Decimal; descricao: string; valorUnitario: Prisma.Decimal; valorTotal: Prisma.Decimal }) => ({
  id: i.id,
  quantidade: num(i.quantidade),
  descricao: i.descricao,
  valorUnitario: num(i.valorUnitario),
  valorTotal: num(i.valorTotal),
});

export async function getOs(db: Db, numero: number): Promise<OsDetail> {
  const r = await db.ordemServico.findUnique({
    where: { numero },
    include: {
      ...listInclude,
      servicos: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      materiais: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
      pagamentos: { orderBy: [{ createdAt: "asc" }, { parcelaNumero: "asc" }, { id: "asc" }] },
      pendencias: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
  if (!r) throw osNotFound();
  const hoje = todaySP();
  const pagamentos = r.pagamentos.map((p) => toPagamento(p, hoje));
  return {
    ...toListItem(r),
    veiculoId: r.veiculoId,
    descontoTipo: r.descontoTipo,
    totalSolda: num(r.totalSolda),
    servicos: r.servicos.map((s) => ({ ...item(s), solda: s.solda })),
    materiais: r.materiais.map(item),
    pagamentos,
    pendencias: r.pendencias.map((p) => ({
      id: p.id,
      descricao: p.descricao,
      dataRetorno: toIsoDate(p.dataRetorno),
      status: p.status,
      createdAt: p.createdAt.toISOString(),
    })),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function listWhere(q: ListQuery): Prisma.OrdemServicoWhereInput {
  const and: Prisma.OrdemServicoWhereInput[] = [{ tipo: q.tipo }];
  if (q.data) and.push({ data: fromIsoDate(q.data) });
  else {
    const range = periodRange(q.ano, q.mes);
    if (range) and.push({ data: range });
  }
  if (q.placa) {
    const placa = escapeLike(q.placa.toUpperCase().replace(/[^A-Z0-9]/g, ""));
    if (placa) and.push({ OR: [{ placa: { contains: placa } }, { veiculo: { placa: { contains: placa } } }] });
  }
  if (q.clienteId) and.push({ clienteId: q.clienteId });
  if (q.cliente) and.push({ cliente: { nome: { contains: escapeLike(q.cliente), mode: "insensitive" } } });
  return { AND: and };
}

export async function listOs(prisma: PrismaClient, q: ListQuery): Promise<OsListResponse> {
  const where = listWhere(q);
  const [total, rows, soma, pago] = await Promise.all([
    prisma.ordemServico.count({ where }),
    prisma.ordemServico.findMany({ where, include: listInclude, orderBy: { numero: "desc" }, ...pageArgs(q) }),
    prisma.ordemServico.aggregate({ where, _sum: { totalServicos: true, totalMateriais: true, descontoValor: true } }),
    // valorLiquido é NOT NULL aqui (gravado = valor quando não há taxa), então o ?? valor do postomolas já está embutido
    prisma.osPagamento.aggregate({ where: { ordemServico: where }, _sum: { valorLiquido: true } }),
  ]);
  const zero = new Prisma.Decimal(0);
  return {
    data: rows.map(toListItem),
    meta: pageMeta(q.page, q.pageSize, total),
    resumo: {
      quantidade: total,
      ...totais({
        totalServicos: soma._sum.totalServicos ?? zero,
        totalMateriais: soma._sum.totalMateriais ?? zero,
        descontoValor: soma._sum.descontoValor ?? zero,
      }),
      totalPago: num(pago._sum.valorLiquido ?? zero),
    },
  };
}

// ---------- escrita do cabeçalho ----------

async function assertExists(db: Db, numero: number) {
  const r = await db.ordemServico.findUnique({ where: { numero }, select: { numero: true, tipo: true, clienteId: true, veiculoId: true } });
  if (!r) throw osNotFound();
  return r;
}

async function checkRefs(db: Db, clienteId: string, veiculoId: string | null, funcionarioIds?: string[]) {
  const cliente = await db.cliente.findUnique({ where: { id: clienteId }, select: { id: true } });
  if (!cliente) throw invalid("clienteId", "Cliente não encontrado");
  if (veiculoId) {
    const v = await db.veiculo.findUnique({ where: { id: veiculoId }, select: { clienteId: true } });
    if (!v || v.clienteId !== clienteId) throw invalid("veiculoId", "Veículo não pertence ao cliente");
  }
  if (funcionarioIds?.length) {
    const ids = [...new Set(funcionarioIds)];
    const found = await db.colaborador.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw invalid("funcionarioIds", "Funcionário não encontrado");
  }
}

export async function createOs(prisma: PrismaClient, data: CreateOsData): Promise<OsDetail> {
  await checkRefs(prisma, data.clienteId, data.veiculoId, data.funcionarioIds);
  const ids = [...new Set(data.funcionarioIds)];
  const created = await prisma.ordemServico.create({
    data: {
      tipo: data.tipo,
      data: fromIsoDate(data.data),
      clienteId: data.clienteId,
      veiculoId: data.veiculoId,
      // veículo cadastrado: modelo/placa digitados não valem
      modelo: data.veiculoId ? null : data.modelo,
      placa: data.veiculoId ? null : data.placa,
      nf: data.nf,
      nfs: data.nfs,
      vencimento: data.vencimento ? fromIsoDate(data.vencimento) : null,
      funcionarios: { create: ids.map((colaboradorId) => ({ colaboradorId })) },
    },
    select: { numero: true },
  });
  return getOs(prisma, created.numero);
}

export async function updateOs(prisma: PrismaClient, numero: number, patch: UpdateOsData): Promise<OsDetail> {
  const current = await assertExists(prisma, numero);
  const clienteId = patch.clienteId ?? current.clienteId;
  const veiculoId = patch.veiculoId !== undefined ? patch.veiculoId : current.veiculoId;
  await checkRefs(prisma, clienteId, veiculoId, patch.funcionarioIds);

  const data: Prisma.OrdemServicoUncheckedUpdateInput = {
    ...(patch.data ? { data: fromIsoDate(patch.data) } : {}),
    ...(patch.clienteId ? { clienteId } : {}),
    ...(patch.veiculoId !== undefined ? { veiculoId } : {}),
    ...(patch.modelo !== undefined ? { modelo: patch.modelo } : {}),
    ...(patch.placa !== undefined ? { placa: patch.placa } : {}),
    ...(patch.nf !== undefined ? { nf: patch.nf } : {}),
    ...(patch.nfs !== undefined ? { nfs: patch.nfs } : {}),
    ...(patch.vencimento !== undefined ? { vencimento: patch.vencimento ? fromIsoDate(patch.vencimento) : null } : {}),
  };
  if (veiculoId) Object.assign(data, { modelo: null, placa: null });

  await prisma.$transaction(async (tx) => {
    await tx.ordemServico.update({ where: { numero }, data });
    if (patch.funcionarioIds) {
      await tx.osFuncionario.deleteMany({ where: { osNumero: numero } });
      const ids = [...new Set(patch.funcionarioIds)];
      if (ids.length) await tx.osFuncionario.createMany({ data: ids.map((colaboradorId) => ({ osNumero: numero, colaboradorId })) });
    }
    // documentos de cliente vinculados só podem ser do mesmo cliente
    if (patch.clienteId && patch.clienteId !== current.clienteId) {
      await tx.documento.updateMany({ where: { osNumero: numero, NOT: { clienteId } }, data: { osNumero: null } });
    }
  });
  return getOs(prisma, numero);
}

export async function deleteOs(prisma: PrismaClient, numero: number): Promise<void> {
  const { count } = await prisma.ordemServico.deleteMany({ where: { numero } });
  if (count === 0) throw osNotFound();
}

/** Orçamento → OS: só muda o tipo (número, itens e pagamentos ficam). */
export async function converterOs(prisma: PrismaClient, numero: number): Promise<OsDetail> {
  const current = await assertExists(prisma, numero);
  if (current.tipo === "SERVICO") throw new AppError(409, ERROR_CODES.OS_JA_SERVICO, "Esta OS já é de serviço");
  await prisma.ordemServico.update({ where: { numero }, data: { tipo: "SERVICO" } });
  return getOs(prisma, numero);
}

// ---------- totais e desconto ----------

/** Recalcula os totais gravados; o desconto (R$ fixo) não passa do total geral. Chamar na transação da mudança. */
export async function recalcTotais(tx: Tx, numero: number): Promise<void> {
  const [s, solda, m, os] = await Promise.all([
    tx.osServico.aggregate({ where: { osNumero: numero }, _sum: { valorTotal: true } }),
    tx.osServico.aggregate({ where: { osNumero: numero, solda: true }, _sum: { valorTotal: true } }),
    tx.osMaterial.aggregate({ where: { osNumero: numero }, _sum: { valorTotal: true } }),
    tx.ordemServico.findUniqueOrThrow({ where: { numero }, select: { descontoValor: true } }),
  ]);
  const zero = new Prisma.Decimal(0);
  const totalServicos = s._sum.valorTotal ?? zero;
  const totalMateriais = m._sum.valorTotal ?? zero;
  const geral = totalServicos.add(totalMateriais);
  await tx.ordemServico.update({
    where: { numero },
    data: {
      totalServicos,
      totalMateriais,
      totalSolda: solda._sum.valorTotal ?? zero,
      descontoValor: Prisma.Decimal.min(os.descontoValor, geral),
    },
  });
}

/** Grava o R$ final do desconto, calculado sobre o total atual. */
export async function setDesconto(prisma: PrismaClient, numero: number, tipo: "PERCENTUAL" | "VALOR", valor: number): Promise<OsDetail> {
  const os = await prisma.ordemServico.findUnique({ where: { numero }, select: { totalServicos: true, totalMateriais: true } });
  if (!os) throw osNotFound();
  const geral = os.totalServicos.add(os.totalMateriais);
  const reais =
    tipo === "PERCENTUAL"
      ? geral.mul(valor).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)
      : new Prisma.Decimal(valor).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  if (reais.gt(geral)) {
    throw new AppError(400, ERROR_CODES.DESCONTO_MAIOR_QUE_TOTAL, `Desconto maior que o total da OS (R$ ${geral.toFixed(2)})`, [
      { path: "valor", message: "Desconto maior que o total" },
    ]);
  }
  await prisma.ordemServico.update({ where: { numero }, data: { descontoTipo: tipo, descontoValor: reais } });
  return getOs(prisma, numero);
}

export async function removeDesconto(prisma: PrismaClient, numero: number): Promise<OsDetail> {
  const { count } = await prisma.ordemServico.updateMany({ where: { numero }, data: { descontoTipo: null, descontoValor: 0 } });
  if (count === 0) throw osNotFound();
  return getOs(prisma, numero);
}
