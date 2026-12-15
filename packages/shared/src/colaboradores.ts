import { z } from "zod";
import { isValidCpf } from "./br";
import { isoDateSchema } from "./dates";
import { cepDigits, optionalDigits, optionalEmail, optionalRg, optionalText, phoneDigits, queryBoolean } from "./fields";
import { paginationMetaSchema, paginationQuerySchema } from "./pagination";

const fields = {
  nomeCompleto: z
    .string({ error: "Informe o nome completo" })
    .trim()
    .min(1, "Informe o nome completo")
    .max(150, "Máximo de 150 caracteres"),
  cpf: optionalDigits((d) => isValidCpf(d), "CPF inválido"),
  rg: optionalRg(),
  celular: phoneDigits(),
  email: optionalEmail(),
  cep: cepDigits(),
  rua: optionalText(150),
  numero: optionalText(20),
  bairro: optionalText(100),
  dataNascimento: z.preprocess((v) => (v === "" ? null : v), isoDateSchema.nullable()),
  ativo: z.boolean(),
};

const optional = Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, s.optional()])) as {
  [K in keyof typeof fields]: z.ZodOptional<(typeof fields)[K]>;
};

type Fields = { [K in keyof typeof fields]: z.output<(typeof fields)[K]> };

export const createColaboradorSchema = z
  .object({ ...optional, nomeCompleto: fields.nomeCompleto, ativo: fields.ativo.default(true) })
  .transform((c): Fields => {
    const out = { ...c } as Record<string, unknown>;
    for (const k of Object.keys(fields)) if (out[k] === undefined) out[k] = null;
    return out as Fields;
  });
export type CreateColaboradorInput = z.input<typeof createColaboradorSchema>;
export type CreateColaboradorData = z.output<typeof createColaboradorSchema>;

/** Parcial; `ativo: false` inativa (não há exclusão de colaborador). */
export const updateColaboradorSchema = z.object(optional);
export type UpdateColaboradorInput = z.input<typeof updateColaboradorSchema>;
export type UpdateColaboradorData = z.output<typeof updateColaboradorSchema>;

export const listColaboradoresQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(100, "pageSize máximo é 100").default(15),
  ativo: queryBoolean().optional(),
});
export type ListColaboradoresQuery = z.input<typeof listColaboradoresQuerySchema>;

export const colaboradorSchema = z.object({
  id: z.string(),
  nomeCompleto: z.string(),
  cpf: z.string().nullable(),
  rg: z.string().nullable(),
  celular: z.string().nullable(),
  email: z.string().nullable(),
  cep: z.string().nullable(),
  rua: z.string().nullable(),
  numero: z.string().nullable(),
  bairro: z.string().nullable(),
  /** YYYY-MM-DD */
  dataNascimento: z.string().nullable(),
  ativo: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Colaborador = z.infer<typeof colaboradorSchema>;

export const colaboradorListResponseSchema = z.object({ data: z.array(colaboradorSchema), meta: paginationMetaSchema });
export type ColaboradorListResponse = z.infer<typeof colaboradorListResponseSchema>;

/** Lista enxuta de ativos (seleção na OS). */
export const colaboradorOptionSchema = z.object({ id: z.string(), nomeCompleto: z.string() });
export type ColaboradorOption = z.infer<typeof colaboradorOptionSchema>;
export const colaboradorOptionsResponseSchema = z.object({ data: z.array(colaboradorOptionSchema) });
