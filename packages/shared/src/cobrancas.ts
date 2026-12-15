import { z } from "zod";
import { anoMesQuerySchema } from "./dates";
import { paginationMetaSchema } from "./pagination";
import { STATUS_PAGAMENTO } from "./ordens-servico";

/** Abas de cobrança: só boleto e pix parcelado (pix à vista e dinheiro já entram pagos e ficam fora). */
export const TIPOS_COBRANCA = ["BOLETO", "PIX"] as const;
export type TipoCobranca = (typeof TIPOS_COBRANCA)[number];

const contains = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

export const listCobrancasQuerySchema = anoMesQuerySchema
  .extend({
    page: z.coerce.number().int().min(1, "page deve ser >= 1").default(1),
    pageSize: z.coerce.number().int().min(1).max(100, "pageSize máximo é 100").default(20),
    tipo: z.enum(TIPOS_COBRANCA, { error: "Tipo deve ser BOLETO ou PIX" }),
    /** número ou código (AAAA-NNNN) da OS: contém (texto, como no postomolas) */
    os: z
      .string()
      .trim()
      .max(15)
      .regex(/^[\d-]*$/, "Use só dígitos e hífen no número da OS")
      .optional()
      .transform((v) => v || undefined),
    nf: contains(30),
    nfs: contains(30),
    placa: contains(10),
    cliente: contains(100),
    status: z.enum(STATUS_PAGAMENTO).optional(),
  })
  .superRefine((q, ctx) => {
    if (q.mes !== undefined && q.ano === undefined) ctx.addIssue({ code: "custom", path: ["ano"], message: "Informe o ano junto com o mês" });
  });
export type ListCobrancasQuery = z.input<typeof listCobrancasQuerySchema>;

export const cobrancaSchema = z.object({
  pagamentoId: z.string(),
  osNumero: z.number().int(),
  /** AAAA-NNNN */
  osCodigo: z.string(),
  nf: z.string().nullable(),
  nfs: z.string().nullable(),
  placa: z.string().nullable(),
  modelo: z.string().nullable(),
  cliente: z.object({ id: z.string(), nome: z.string() }),
  dataOs: z.string(),
  tipo: z.enum(TIPOS_COBRANCA),
  parcelaNumero: z.number().int(),
  parcelaTotal: z.number().int(),
  vencimento: z.string().nullable(),
  valor: z.number(),
  status: z.enum(STATUS_PAGAMENTO),
  pagoEm: z.string().nullable(),
});
export type Cobranca = z.infer<typeof cobrancaSchema>;

const somas = z.object({ pendente: z.number(), vencido: z.number(), pago: z.number() });

export const cobrancaListResponseSchema = z.object({
  data: z.array(cobrancaSchema),
  meta: paginationMetaSchema,
  /** somas por status no filtro (ignora o filtro de status) */
  resumo: somas,
});
export type CobrancaListResponse = z.infer<typeof cobrancaListResponseSchema>;

export const cobrancaGraficoQuerySchema = z.object({
  ano: z.coerce.number().int().min(2000, "Ano inválido").max(2100, "Ano inválido"),
  tipo: z.enum(TIPOS_COBRANCA, { error: "Tipo deve ser BOLETO ou PIX" }),
});

/** Por mês de vencimento (parcelas sem vencimento ficam fora). */
export const cobrancaGraficoSchema = z.object({ data: z.array(somas.extend({ mes: z.number().int() })) });
export type CobrancaGrafico = z.infer<typeof cobrancaGraficoSchema>;
