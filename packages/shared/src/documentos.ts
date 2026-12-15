import { z } from "zod";
import { anoMesQuerySchema, isoDateSchema, todaySP } from "./dates";
import { optionalText } from "./fields";
import { paginationMetaSchema } from "./pagination";

/** Dono do documento: cada escopo tem os próprios tipos. */
export const DOC_ESCOPOS = ["COLABORADOR", "CLIENTE"] as const;
export type DocEscopo = (typeof DOC_ESCOPOS)[number];

// ---------- tipos de documento (cadastráveis) ----------

export const createDocTipoSchema = z.object({
  nome: z.string({ error: "Informe o nome" }).trim().min(1, "Informe o nome").max(80, "Máximo de 80 caracteres"),
});
export type CreateDocTipoInput = z.input<typeof createDocTipoSchema>;
export const updateDocTipoSchema = createDocTipoSchema;

export const docTipoSchema = z.object({ id: z.string(), nome: z.string(), documentosCount: z.number().int() });
export type DocTipo = z.infer<typeof docTipoSchema>;
export const docTipoListResponseSchema = z.object({ data: z.array(docTipoSchema) });

// ---------- documentos ----------

/** Campos do upload (multipart, enviados ANTES dos arquivos). `data` padrão = hoje em São Paulo. */
export const documentoFieldsSchema = z.object({
  tipoId: z.string({ error: "Informe o tipo do documento" }).trim().min(1, "Informe o tipo do documento"),
  data: z
    .preprocess((v) => (v === undefined || v === "" ? todaySP() : v), isoDateSchema),
  observacao: optionalText(500).optional().transform((v) => v ?? null),
  /** Só documentos de cliente: OS do mesmo cliente. */
  osNumero: z.preprocess(
    (v) => (v === undefined || v === "" ? null : v),
    z.coerce.number().int().positive("Número de OS inválido").nullable(),
  ),
});
export type DocumentoFields = z.output<typeof documentoFieldsSchema>;

export const updateDocumentoSchema = z.object({
  tipoId: z.string().trim().min(1, "Informe o tipo do documento").optional(),
  data: isoDateSchema.optional(),
  observacao: optionalText(500).optional(),
  /** Só documentos de cliente; null desvincula. */
  osNumero: z.number().int().positive("Número de OS inválido").nullable().optional(),
});
export type UpdateDocumentoInput = z.input<typeof updateDocumentoSchema>;

export const listDocumentosQuerySchema = anoMesQuerySchema
  .extend({
    page: z.coerce.number().int().min(1, "page deve ser >= 1").default(1),
    pageSize: z.coerce.number().int().min(1).max(100, "pageSize máximo é 100").default(10),
    tipoId: z.string().trim().min(1).optional(),
    /** Só documentos de cliente: os vinculados a essa OS. */
    osNumero: z.coerce.number().int().positive().optional(),
  })
  .superRefine((q, ctx) => {
    if (q.mes !== undefined && q.ano === undefined) ctx.addIssue({ code: "custom", path: ["ano"], message: "Informe o ano junto com o mês" });
  });
export type ListDocumentosQuery = z.input<typeof listDocumentosQuerySchema>;

export const documentoSchema = z.object({
  id: z.string(),
  tipo: z.object({ id: z.string(), nome: z.string() }),
  /** YYYY-MM-DD */
  data: z.string(),
  observacao: z.string().nullable(),
  /** Só documentos de cliente (OS vinculada). */
  osNumero: z.number().int().nullable(),
  /** AAAA-NNNN da OS vinculada (null sem OS) */
  osCodigo: z.string().nullable(),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number().int(),
  createdAt: z.string(),
  createdBy: z.object({ id: z.string(), name: z.string() }).nullable(),
});
export type Documento = z.infer<typeof documentoSchema>;

export const documentoListResponseSchema = z.object({
  data: z.array(documentoSchema),
  meta: paginationMetaSchema,
  /** Contagem por tipo no período filtrado (ignora o filtro de tipo e a paginação). */
  porTipo: z.array(z.object({ tipoId: z.string(), nome: z.string(), count: z.number().int() })),
});
export type DocumentoListResponse = z.infer<typeof documentoListResponseSchema>;
export const documentoCreatedResponseSchema = z.object({ data: z.array(documentoSchema) });
