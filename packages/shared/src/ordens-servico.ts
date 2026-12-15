import { z } from "zod";
import { anoMesQuerySchema, isoDateSchema, todaySP } from "./dates";
import { optionalText } from "./fields";
import { paginationMetaSchema } from "./pagination";
import { placaSchema } from "./br";

export const TIPOS_OS = ["SERVICO", "ORCAMENTO"] as const;
export type TipoOs = (typeof TIPOS_OS)[number];

export const TIPOS_DESCONTO = ["PERCENTUAL", "VALOR"] as const;
export type TipoDesconto = (typeof TIPOS_DESCONTO)[number];

export const TIPOS_PAGAMENTO = ["PIX", "BOLETO", "DEBITO", "CREDITO", "DINHEIRO"] as const;
export type TipoPagamento = (typeof TIPOS_PAGAMENTO)[number];

/** Gravado: PENDENTE | PAGO. Na resposta, PENDENTE com vencimento antes de hoje (São Paulo) vira VENCIDO. */
export const STATUS_PAGAMENTO = ["PENDENTE", "PAGO", "VENCIDO"] as const;
export type StatusPagamento = (typeof STATUS_PAGAMENTO)[number];

export const STATUS_PENDENCIA = ["PENDENTE", "REALIZADO"] as const;
export type StatusPendencia = (typeof STATUS_PENDENCIA)[number];

/** Observação impressa no orçamento. */
export const OBS_ORCAMENTO = "OBS: SUJEITO A ALTERAÇÃO APÓS DESMONTAGEM";

// ---------- dinheiro ----------

const toCents = (v: number) => Math.round(v * 100);

/** Arredonda para centavos. */
export const round2 = (v: number) => toCents(v) / 100;

/** N parcelas: as N−1 primeiras = floor(V/N) em centavos; a última absorve a sobra. */
export function parcelasValores(valor: number, n: number): number[] {
  const cents = toCents(valor);
  const base = Math.floor(cents / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? cents - base * (n - 1) : base) / 100);
}

/** Valor líquido de débito/crédito: V − V·T/100 (centavos). */
export const valorLiquido = (valor: number, taxaPercentual: number) => round2(valor - (valor * taxaPercentual) / 100);

/** Código exibido da OS: AAAA-NNNN (ano da data da OS + número global com 4 dígitos; não reinicia por ano). */
export const osCodigo = (numero: number, dataIso: string) => `${dataIso.slice(0, 4)}-${String(numero).padStart(4, "0")}`;

/** Total pago da OS (igual ao postomolas): Σ (valorLiquido ?? valor) de TODOS os pagamentos, qualquer status. */
export const somaPagamentos = (pagamentos: { valor: number; valorLiquido: number | null }[]) =>
  pagamentos.reduce((s, p) => s + toCents(p.valorLiquido ?? p.valor), 0) / 100;

const money = (label: string) =>
  z
    .number({ error: `${label} deve ser um número` })
    .positive(`${label} deve ser maior que zero`)
    .max(99_999_999.99, `${label} muito alto`)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, `${label}: no máximo 2 casas decimais`);

const quantidade = z
  .number({ error: "Quantidade deve ser um número" })
  .positive("Quantidade deve ser maior que zero")
  .max(9_999_999.999, "Quantidade muito alta")
  .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, "Quantidade: no máximo 3 casas decimais");

const descricao = z.string({ error: "Informe a descrição" }).trim().min(1, "Informe a descrição").max(500, "Máximo de 500 caracteres");

// ---------- OS (cabeçalho) ----------

const veiculoManual = {
  modelo: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() || null : v),
    z.string().max(60, "Máximo de 60 caracteres").nullable(),
  ),
  placa: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), placaSchema.nullable()),
};

const osFields = {
  tipo: z.enum(TIPOS_OS, { error: "Tipo deve ser SERVICO ou ORCAMENTO" }),
  data: isoDateSchema,
  clienteId: z.string({ error: "Informe o cliente" }).trim().min(1, "Informe o cliente"),
  /** Veículo cadastrado do cliente; se vier, modelo/placa digitados são ignorados (gravados null). */
  veiculoId: z.preprocess((v) => (v === "" ? null : v), z.string().min(1).nullable()),
  ...veiculoManual,
  /** Colaboradores (funcionários) que trabalharam na OS. */
  funcionarioIds: z.array(z.string().min(1)).max(50, "Máximo de 50 funcionários"),
  nf: optionalText(30),
  nfs: optionalText(30),
  vencimento: z.preprocess((v) => (v === "" ? null : v), isoDateSchema.nullable()),
};

export const createOsSchema = z.object({
  tipo: osFields.tipo.default("SERVICO"),
  data: z.preprocess((v) => (v === undefined || v === "" ? todaySP() : v), isoDateSchema),
  clienteId: osFields.clienteId,
  veiculoId: osFields.veiculoId.optional().transform((v) => v ?? null),
  modelo: osFields.modelo.optional().transform((v) => v ?? null),
  placa: osFields.placa.optional().transform((v) => v ?? null),
  funcionarioIds: osFields.funcionarioIds.default([]),
  nf: osFields.nf.optional().transform((v) => v ?? null),
  nfs: osFields.nfs.optional().transform((v) => v ?? null),
  vencimento: osFields.vencimento.optional().transform((v) => v ?? null),
});
export type CreateOsInput = z.input<typeof createOsSchema>;
export type CreateOsData = z.output<typeof createOsSchema>;

/** Cabeçalho parcial. O tipo não muda por aqui (orçamento → OS: POST /converter). */
export const updateOsSchema = z.object({
  data: osFields.data.optional(),
  clienteId: osFields.clienteId.optional(),
  veiculoId: osFields.veiculoId.optional(),
  modelo: osFields.modelo.optional(),
  placa: osFields.placa.optional(),
  funcionarioIds: osFields.funcionarioIds.optional(),
  nf: osFields.nf.optional(),
  nfs: osFields.nfs.optional(),
  vencimento: osFields.vencimento.optional(),
});
export type UpdateOsInput = z.input<typeof updateOsSchema>;
export type UpdateOsData = z.output<typeof updateOsSchema>;

/** Desconto: `valor` é o percentual (PERCENTUAL) ou o R$ (VALOR); a API grava sempre o R$ final, calculado sobre o total atual. */
export const descontoSchema = z
  .object({
    tipo: z.enum(TIPOS_DESCONTO, { error: "Tipo deve ser PERCENTUAL ou VALOR" }),
    valor: z.number({ error: "Informe o desconto" }).positive("Desconto deve ser maior que zero"),
  })
  .superRefine((d, ctx) => {
    if (d.tipo === "PERCENTUAL" && d.valor > 100) ctx.addIssue({ code: "custom", path: ["valor"], message: "Percentual máximo é 100" });
  });
export type DescontoInput = z.input<typeof descontoSchema>;

// ---------- itens ----------

export const createServicoSchema = z.object({
  quantidade,
  descricao,
  valorUnitario: money("Valor unitário"),
  solda: z.boolean().default(false),
});
export const updateServicoSchema = z.object({
  quantidade: quantidade.optional(),
  descricao: descricao.optional(),
  valorUnitario: money("Valor unitário").optional(),
  solda: z.boolean().optional(),
});
export const createMaterialSchema = createServicoSchema.omit({ solda: true });
export const updateMaterialSchema = updateServicoSchema.omit({ solda: true });
export type CreateServicoInput = z.input<typeof createServicoSchema>;
export type CreateMaterialInput = z.input<typeof createMaterialSchema>;

export const osItemSchema = z.object({
  id: z.string(),
  quantidade: z.number(),
  descricao: z.string(),
  valorUnitario: z.number(),
  /** quantidade × valor unitário (centavos) */
  valorTotal: z.number(),
});
export const osServicoSchema = osItemSchema.extend({ solda: z.boolean() });
export type OsMaterial = z.infer<typeof osItemSchema>;
export type OsServico = z.infer<typeof osServicoSchema>;

// ---------- pagamentos ----------

/**
 * Lançamento de pagamento (gera 1..N linhas):
 * - PIX à vista (parcelado ausente/false) e DINHEIRO: 1 linha já PAGA;
 * - PIX parcelado e BOLETO: `parcelas` linhas PENDENTES (floor por parcela; a última absorve a sobra),
 *   `vencimentos[i]` opcional para cada parcela;
 * - DEBITO e CREDITO: 1 linha PENDENTE com `taxaPercentual` (obrigatória) e valor líquido; CREDITO grava
 *   `parcelasCredito` em parcelaTotal dessa única linha.
 */
export const createPagamentoSchema = z
  .object({
    tipo: z.enum(TIPOS_PAGAMENTO, { error: "Tipo deve ser PIX, BOLETO, DEBITO, CREDITO ou DINHEIRO" }),
    valor: money("Valor"),
    parcelado: z.boolean().optional(),
    parcelas: z.number().int().min(1, "Mínimo de 1 parcela").max(60, "Máximo de 60 parcelas").optional(),
    vencimentos: z.array(isoDateSchema.nullable()).optional(),
    taxaPercentual: z.number().min(0, "Taxa não pode ser negativa").max(100, "Taxa máxima é 100").optional(),
    parcelasCredito: z.number().int().min(1, "Mínimo de 1 parcela").max(24, "Máximo de 24 parcelas").optional(),
  })
  .superRefine((p, ctx) => {
    const parcelado = p.tipo === "BOLETO" || (p.tipo === "PIX" && p.parcelado === true);
    if (parcelado) {
      const n = p.parcelas ?? 1;
      if (p.vencimentos && p.vencimentos.length !== n) {
        ctx.addIssue({ code: "custom", path: ["vencimentos"], message: `Informe ${n} vencimento(s) (um por parcela)` });
      }
      if (Math.round(p.valor * 100) < n) ctx.addIssue({ code: "custom", path: ["parcelas"], message: "Valor menor que o número de parcelas" });
    }
    if ((p.tipo === "DEBITO" || p.tipo === "CREDITO") && p.taxaPercentual === undefined) {
      ctx.addIssue({ code: "custom", path: ["taxaPercentual"], message: "Informe a taxa percentual" });
    }
  });
export type CreatePagamentoInput = z.input<typeof createPagamentoSchema>;

export const updatePagamentoStatusSchema = z.object({
  status: z.enum(["PENDENTE", "PAGO"], { error: "Status deve ser PENDENTE ou PAGO" }),
});

export const pagamentoSchema = z.object({
  id: z.string(),
  tipo: z.enum(TIPOS_PAGAMENTO),
  aVista: z.boolean(),
  parcelaNumero: z.number().int(),
  parcelaTotal: z.number().int(),
  vencimento: z.string().nullable(),
  taxaPercentual: z.number().nullable(),
  valor: z.number(),
  valorLiquido: z.number(),
  status: z.enum(STATUS_PAGAMENTO),
  /** Data em que foi marcado como pago (YYYY-MM-DD). */
  pagoEm: z.string().nullable(),
  createdAt: z.string(),
});
export type Pagamento = z.infer<typeof pagamentoSchema>;

// ---------- pendências ----------

export const createPendenciaSchema = z.object({
  descricao,
  dataRetorno: isoDateSchema,
});
export const updatePendenciaSchema = z.object({
  descricao: descricao.optional(),
  dataRetorno: isoDateSchema.optional(),
  status: z.enum(STATUS_PENDENCIA).optional(),
});
export const pendenciaSchema = z.object({
  id: z.string(),
  descricao: z.string(),
  dataRetorno: z.string(),
  status: z.enum(STATUS_PENDENCIA),
  createdAt: z.string(),
});
export type Pendencia = z.infer<typeof pendenciaSchema>;

// ---------- respostas ----------

const totaisFields = {
  totalServicos: z.number(),
  totalMateriais: z.number(),
  /** serviços + materiais */
  totalGeral: z.number(),
  /** R$ do desconto (0 sem desconto) */
  desconto: z.number(),
  /** max(0, totalGeral − desconto) */
  totalComDesconto: z.number(),
};

export const osListItemSchema = z.object({
  numero: z.number().int(),
  /** AAAA-NNNN (ver `osCodigo`) */
  codigo: z.string(),
  tipo: z.enum(TIPOS_OS),
  data: z.string(),
  cliente: z.object({ id: z.string(), nome: z.string(), documento: z.string().nullable() }),
  funcionarios: z.array(z.object({ id: z.string(), nomeCompleto: z.string() })),
  /** do veículo cadastrado ou digitados */
  placa: z.string().nullable(),
  modelo: z.string().nullable(),
  nf: z.string().nullable(),
  nfs: z.string().nullable(),
  vencimento: z.string().nullable(),
  ...totaisFields,
  /** tipos distintos dos pagamentos lançados */
  tiposPagamento: z.array(z.enum(TIPOS_PAGAMENTO)),
  /** Σ (valorLiquido ?? valor) de TODOS os pagamentos, qualquer status (postomolas) */
  totalPago: z.number(),
});
export type OsListItem = z.infer<typeof osListItemSchema>;

export const osListResponseSchema = z.object({
  data: z.array(osListItemSchema),
  meta: paginationMetaSchema,
  /** somas de todas as OS do filtro (não só da página) */
  resumo: z.object({ quantidade: z.number().int(), ...totaisFields, totalPago: z.number() }),
});
export type OsListResponse = z.infer<typeof osListResponseSchema>;

export const osDetailSchema = osListItemSchema.extend({
  veiculoId: z.string().nullable(),
  descontoTipo: z.enum(TIPOS_DESCONTO).nullable(),
  totalSolda: z.number(),
  servicos: z.array(osServicoSchema),
  materiais: z.array(osItemSchema),
  pagamentos: z.array(pagamentoSchema),
  pendencias: z.array(pendenciaSchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OsDetail = z.infer<typeof osDetailSchema>;

export const listOsQuerySchema = anoMesQuerySchema
  .extend({
    page: z.coerce.number().int().min(1, "page deve ser >= 1").default(1),
    pageSize: z.coerce.number().int().min(1).max(100, "pageSize máximo é 100").default(15),
    tipo: z.enum(TIPOS_OS).default("SERVICO"),
    /** data exata (tem prioridade sobre ano/mês) */
    data: isoDateSchema.optional(),
    placa: z.string().trim().max(10).optional().transform((v) => v || undefined),
    clienteId: z.string().trim().min(1).optional(),
    /** nome do cliente (contém) */
    cliente: z.string().trim().max(100).optional().transform((v) => v || undefined),
  })
  .superRefine((q, ctx) => {
    if (q.mes !== undefined && q.ano === undefined) ctx.addIssue({ code: "custom", path: ["ano"], message: "Informe o ano junto com o mês" });
  });
export type ListOsQuery = z.input<typeof listOsQuerySchema>;

export const graficoAnoQuerySchema = z.object({
  ano: z.coerce.number().int().min(2000, "Ano inválido").max(2100, "Ano inválido"),
});

export const osGraficoMensalSchema = z.object({
  data: z.array(
    z.object({
      mes: z.number().int(),
      totalOs: z.number().int(),
      totalServicos: z.number(),
      totalMateriais: z.number(),
      totalGeral: z.number(),
      desconto: z.number(),
      totalComDesconto: z.number(),
      /** Σ itens de serviço com solda */
      totalSolda: z.number(),
    }),
  ),
});
export type OsGraficoMensal = z.infer<typeof osGraficoMensalSchema>;
