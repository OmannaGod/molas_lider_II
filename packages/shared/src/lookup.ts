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
