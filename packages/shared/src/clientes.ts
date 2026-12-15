import { z } from "zod";
import { UFS, isValidCnpj, isValidCpf, onlyDigits, placaSchema } from "./br";
import { paginationMetaSchema, paginationQuerySchema } from "./pagination";

export const TIPOS_CLIENTE = ["FISICA", "JURIDICA"] as const;
export type TipoCliente = (typeof TIPOS_CLIENTE)[number];

export const REGIMES_TRIBUTARIOS = ["SIMPLES", "PRESUMIDO", "REAL"] as const;
export type RegimeTributario = (typeof REGIMES_TRIBUTARIOS)[number];

/** Indicador de IE do destinatário (NF-e): 1 contribuinte, 2 isento, 9 não contribuinte. */
export const INDICADORES_IE = [1, 2, 9] as const;

// ---------- campos ----------

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

const text = (max: number) =>
  z.preprocess(blankToNull, z.string().trim().max(max, `Máximo de ${max} caracteres`).nullable());

/** Só dígitos; vazio vira null. */
const digits = (check: (d: string) => boolean, message: string) =>
  z.preprocess(
    (v) => (typeof v === "string" ? onlyDigits(v) || null : v),
    z.string().refine(check, message).nullable(),
  );

const fields = {
  nome: z.string({ error: "Informe o nome" }).trim().min(1, "Informe o nome").max(150, "Máximo de 150 caracteres"),
  tipo: z.enum(TIPOS_CLIENTE, { error: "Tipo deve ser FISICA ou JURIDICA" }),
  razaoSocial: text(150),
  /** CPF (FISICA) ou CNPJ (JURIDICA); conferido junto com o tipo em clienteRuleIssues. */
  documento: digits((d) => d.length === 11 || d.length === 14, "Documento deve ser CPF (11) ou CNPJ (14 dígitos)"),
  inscricaoEstadual: text(30),
  inscricaoMunicipal: text(30),
  telefone: digits((d) => d.length === 10 || d.length === 11, "Telefone deve ter 10 ou 11 dígitos com DDD"),
  email: z.preprocess(
    blankToNull,
    z.string().trim().toLowerCase().max(150).pipe(z.email("E-mail inválido")).nullable(),
  ),
  cep: digits((d) => d.length === 8, "CEP deve ter 8 dígitos"),
  rua: text(150),
  numero: text(20),
  complemento: text(100),
  bairro: text(100),
  cidade: text(100),
  uf: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() || null : v),
    z.enum(UFS, { error: "UF inválida" }).nullable(),
  ),
  codigoMunicipioIbge: digits((d) => d.length === 7, "Código IBGE deve ter 7 dígitos"),
  regimeTributario: z.preprocess(blankToNull, z.enum(REGIMES_TRIBUTARIOS, { error: "Regime deve ser SIMPLES, PRESUMIDO ou REAL" }).nullable()),
  simplesNacional: z.boolean(),
  retemIss: z.boolean(),
  consumidorFinal: z.boolean(),
  indicadorIe: z.union([z.literal(1), z.literal(2), z.literal(9)], { error: "Indicador de IE deve ser 1, 2 ou 9" }),
};

type Fields = { [K in keyof typeof fields]: z.output<(typeof fields)[K]> };

/**
 * Regras que dependem de mais de um campo (o PATCH confere com os valores já gravados):
 * JURIDICA exige razão social; documento precisa ser CNPJ válido (JURIDICA) ou CPF válido (FISICA).
 */
export function clienteRuleIssues(c: Pick<Fields, "tipo" | "razaoSocial" | "documento">): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  if (c.tipo === "JURIDICA" && !c.razaoSocial) issues.push({ path: "razaoSocial", message: "Informe a razão social" });
  if (c.documento) {
    if (c.tipo === "JURIDICA" && !(c.documento.length === 14 && isValidCnpj(c.documento))) {
      issues.push({ path: "documento", message: "CNPJ inválido" });
    }
    if (c.tipo === "FISICA" && !(c.documento.length === 11 && isValidCpf(c.documento))) {
      issues.push({ path: "documento", message: "CPF inválido" });
    }
  }
  return issues;
}

const optional = Object.fromEntries(Object.entries(fields).map(([k, s]) => [k, s.optional()])) as {
  [K in keyof typeof fields]: z.ZodOptional<(typeof fields)[K]>;
};

export const createClienteSchema = z
  .object({
    ...optional,
    nome: fields.nome,
    tipo: fields.tipo.default("JURIDICA"),
    simplesNacional: fields.simplesNacional.default(false),
    retemIss: fields.retemIss.default(false),
    consumidorFinal: fields.consumidorFinal.default(false),
    indicadorIe: fields.indicadorIe.default(9),
  })
  .transform((c): Fields => {
    const filled = { ...c } as Record<string, unknown>;
    for (const k of Object.keys(fields)) if (filled[k] === undefined) filled[k] = null;
    const out = filled as Fields;
    // pessoa física não tem razão social
    return out.tipo === "FISICA" ? { ...out, razaoSocial: null } : out;
  })
  .superRefine((c, ctx) => {
    for (const i of clienteRuleIssues(c)) ctx.addIssue({ code: "custom", path: [i.path], message: i.message });
  });
export type CreateClienteInput = z.input<typeof createClienteSchema>;
export type CreateClienteData = z.output<typeof createClienteSchema>;

/** Parcial; as regras entre campos são conferidas na API com os valores atuais. */
export const updateClienteSchema = z.object(optional);
export type UpdateClienteInput = z.input<typeof updateClienteSchema>;
export type UpdateClienteData = z.output<typeof updateClienteSchema>;

export const listClientesQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(100, "pageSize máximo é 100").default(15),
  tipo: z.enum(TIPOS_CLIENTE).optional(),
  cidade: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => v || undefined),
});
export type ListClientesQuery = z.input<typeof listClientesQuerySchema>;

// ---------- veículos ----------

export const createVeiculoSchema = z.object({
  modelo: z
    .string({ error: "Informe o modelo" })
    .trim()
    .min(1, "Informe o modelo")
    .max(60, "Máximo de 60 caracteres")
    .transform((v) => v.toUpperCase()),
  placa: placaSchema,
});
export type CreateVeiculoInput = z.input<typeof createVeiculoSchema>;

export const updateVeiculoSchema = createVeiculoSchema.partial();
export type UpdateVeiculoInput = z.input<typeof updateVeiculoSchema>;

export const veiculoSchema = z.object({
  id: z.string(),
  clienteId: z.string(),
  modelo: z.string(),
  placa: z.string(),
  createdAt: z.string(),
});
export type Veiculo = z.infer<typeof veiculoSchema>;
export const veiculoListResponseSchema = z.object({ data: z.array(veiculoSchema) });

// ---------- respostas ----------

export const clienteSchema = z.object({
  id: z.string(),
  nome: z.string(),
  tipo: z.enum(TIPOS_CLIENTE),
  razaoSocial: z.string().nullable(),
  documento: z.string().nullable(),
  inscricaoEstadual: z.string().nullable(),
  inscricaoMunicipal: z.string().nullable(),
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
  regimeTributario: z.enum(REGIMES_TRIBUTARIOS).nullable(),
  simplesNacional: z.boolean(),
  retemIss: z.boolean(),
  consumidorFinal: z.boolean(),
  indicadorIe: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Cliente = z.infer<typeof clienteSchema>;

export const clienteListItemSchema = clienteSchema.extend({ veiculosCount: z.number().int() });
export type ClienteListItem = z.infer<typeof clienteListItemSchema>;
export const clienteListResponseSchema = z.object({ data: z.array(clienteListItemSchema), meta: paginationMetaSchema });
export type ClienteListResponse = z.infer<typeof clienteListResponseSchema>;

export const clienteDetailSchema = clienteSchema.extend({ veiculos: z.array(veiculoSchema) });
export type ClienteDetail = z.infer<typeof clienteDetailSchema>;
