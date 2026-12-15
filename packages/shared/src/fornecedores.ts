import { z } from "zod";
import { isValidCnpj } from "./br";
import { cepDigits, optionalDigits, optionalEmail, optionalText, phoneDigits } from "./fields";
import { paginationMetaSchema, paginationQuerySchema } from "./pagination";

const fields = {
  razaoSocial: z
    .string({ error: "Informe a razão social" })
    .trim()
    .min(1, "Informe a razão social")
    .max(150, "Máximo de 150 caracteres"),
  nomeFantasia: optionalText(150),
  cnpj: optionalDigits((d) => d.length === 14 && isValidCnpj(d), "CNPJ inválido"),
  telefone: phoneDigits(),
  email: optionalEmail(),
  responsavel: optionalText(100),
  cep: cepDigits(),
  rua: optionalText(150),
  numero: optionalText(20),
  bairro: optionalText(100),
  cidade: optionalText(100),
};

const optional = Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, s.optional()])) as {
  [K in keyof typeof fields]: z.ZodOptional<(typeof fields)[K]>;
};
type Fields = { [K in keyof typeof fields]: z.output<(typeof fields)[K]> };

export const createFornecedorSchema = z.object({ ...optional, razaoSocial: fields.razaoSocial }).transform((c): Fields => {
  const out = { ...c } as Record<string, unknown>;
  for (const k of Object.keys(fields)) if (out[k] === undefined) out[k] = null;
  return out as Fields;
});
export type CreateFornecedorInput = z.input<typeof createFornecedorSchema>;
export type CreateFornecedorData = z.output<typeof createFornecedorSchema>;

export const updateFornecedorSchema = z.object(optional);
export type UpdateFornecedorInput = z.input<typeof updateFornecedorSchema>;
export type UpdateFornecedorData = z.output<typeof updateFornecedorSchema>;

export const listFornecedoresQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(100, "pageSize máximo é 100").default(15),
  cidade: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => v || undefined),
});
export type ListFornecedoresQuery = z.input<typeof listFornecedoresQuerySchema>;

export const fornecedorSchema = z.object({
  id: z.string(),
  razaoSocial: z.string(),
  nomeFantasia: z.string().nullable(),
  cnpj: z.string().nullable(),
  telefone: z.string().nullable(),
  email: z.string().nullable(),
  responsavel: z.string().nullable(),
  cep: z.string().nullable(),
  rua: z.string().nullable(),
  numero: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Fornecedor = z.infer<typeof fornecedorSchema>;
export const fornecedorListResponseSchema = z.object({ data: z.array(fornecedorSchema), meta: paginationMetaSchema });
export type FornecedorListResponse = z.infer<typeof fornecedorListResponseSchema>;
