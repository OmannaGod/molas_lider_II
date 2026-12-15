import { z } from "zod";
import { cepSchema, cnpjSchema } from "./br";

// ---------- Consultas externas (CNPJ / CEP) ----------

export const cnpjParamsSchema = z.object({ cnpj: cnpjSchema });
export const cepParamsSchema = z.object({ cep: cepSchema });

export const cnpjLookupSchema = z.object({
  cnpj: z.string(),
  razaoSocial: z.string(),
  nomeFantasia: z.string().nullable(),
  /** Só dígitos. */
  telefone: z.string().nullable(),
  email: z.string().nullable(),
  cep: z.string().nullable(),
  rua: z.string().nullable(),
  numero: z.string().nullable(),
  complemento: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  codigoMunicipioIbge: z.string().nullable(),
  /** Ex.: "ATIVA", "BAIXADA", "INAPTA". */
  situacaoCadastral: z.string().nullable(),
  /** Cliente já cadastrado com esse CNPJ. */
  existingClienteId: z.string().nullable(),
  /** Fornecedor já cadastrado com esse CNPJ. */
  existingFornecedorId: z.string().nullable(),
});
export type CnpjLookup = z.infer<typeof cnpjLookupSchema>;

export const cepLookupSchema = z.object({
  cep: z.string(),
  rua: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  /** Só o ViaCEP informa; null quando veio da BrasilAPI. */
  codigoMunicipioIbge: z.string().nullable(),
});
export type CepLookup = z.infer<typeof cepLookupSchema>;

// ---------- Lookups enxutos (seleção na OS e nos documentos) ----------

export const lookupQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => v || undefined),
  limit: z.coerce.number().int().min(1).max(50, "limit máximo é 50").default(20),
});
export type LookupQuery = z.input<typeof lookupQuerySchema>;

export const clienteLookupSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.enum(["FISICA", "JURIDICA"]),
  documento: z.string().nullable(),
  /** placas dos veículos (para exibir/buscar) */
  placas: z.array(z.string()),
});
export type ClienteLookup = z.infer<typeof clienteLookupSchema>;
export const clienteLookupResponseSchema = z.object({ data: z.array(clienteLookupSchema) });

export const veiculoLookupResponseSchema = z.object({
  data: z.array(z.object({ id: z.string(), modelo: z.string(), placa: z.string() })),
});

export const osLookupResponseSchema = z.object({
  data: z.array(
    z.object({ numero: z.number().int(), codigo: z.string(), data: z.string(), tipo: z.enum(["SERVICO", "ORCAMENTO"]), placa: z.string().nullable(), modelo: z.string().nullable() }),
  ),
});
