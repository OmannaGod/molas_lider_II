import { type CreateFornecedorInput, type Fornecedor, isValidCnpj, onlyDigits } from '@molas/shared'
import { z } from 'zod'
import { formatCep, formatCnpj, formatPhone } from '@/lib/masks'

export interface FornecedorFormValues {
  cnpj: string
  razaoSocial: string
  nomeFantasia: string
  telefone: string
  email: string
  responsavel: string
  cep: string
  rua: string
  numero: string
  bairro: string
  cidade: string
}
export type FornecedorField = keyof FornecedorFormValues

export const EMPTY_FORNECEDOR: FornecedorFormValues = {
  cnpj: '',
  razaoSocial: '',
  nomeFantasia: '',
  telefone: '',
  email: '',
  responsavel: '',
  cep: '',
  rua: '',
  numero: '',
  bairro: '',
  cidade: '',
}

export const FORNECEDOR_FIELD_LABELS: Record<FornecedorField, string> = {
  cnpj: 'CNPJ',
  razaoSocial: 'Razão social',
  nomeFantasia: 'Nome fantasia',
  telefone: 'Telefone',
  email: 'E-mail',
  responsavel: 'Responsável',
  cep: 'CEP',
  rua: 'Rua',
  numero: 'Número',
  bairro: 'Bairro',
  cidade: 'Cidade',
}

const text = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`)
/** Vazio passa; preenchido precisa cumprir a regra. */
const optional = (check: (v: string) => boolean, message: string) => z.string().trim().refine((v) => v === '' || check(v), message)

export const fornecedorFormSchema = z.object({
  cnpj: optional(isValidCnpj, 'CNPJ inválido'),
  razaoSocial: text(150).min(1, 'Obrigatório'),
  nomeFantasia: text(150),
  telefone: optional((v) => [10, 11].includes(onlyDigits(v).length), 'Telefone incompleto'),
  email: text(150).refine((v) => v === '' || z.email().safeParse(v).success, 'E-mail inválido'),
  responsavel: text(100),
  cep: optional((v) => onlyDigits(v).length === 8, 'CEP incompleto'),
  rua: text(150),
  numero: text(20),
  bairro: text(100),
  cidade: text(100),
})

/** Formata o valor vindo da API/consulta para o campo do formulário. */
function toField(field: FornecedorField, value: string | null | undefined): string {
  if (!value) return ''
  if (field === 'cnpj') return formatCnpj(value)
  if (field === 'cep') return formatCep(value)
  if (field === 'telefone') return formatPhone(value)
  return value.trim()
}

const FIELDS = Object.keys(EMPTY_FORNECEDOR) as FornecedorField[]

export function fromFornecedor(f: Fornecedor): FornecedorFormValues {
  return Object.fromEntries(FIELDS.map((k) => [k, toField(k, f[k])])) as unknown as FornecedorFormValues
}

/** Payload da API: CNPJ, telefone e CEP só dígitos, vazio = null. */
export function toFornecedorInput(v: FornecedorFormValues): CreateFornecedorInput {
  const out = Object.fromEntries(FIELDS.map((k) => [k, v[k].trim() || null])) as Record<FornecedorField, string | null>
  return {
    ...out,
    razaoSocial: v.razaoSocial.trim(),
    cnpj: out.cnpj && onlyDigits(out.cnpj),
    telefone: out.telefone && onlyDigits(out.telefone),
    cep: out.cep && onlyDigits(out.cep),
  }
}

export interface LookupConflict {
  field: FornecedorField
  label: string
  current: string
  incoming: string
}

/**
 * Junta o resultado de uma consulta (CNPJ/CEP) ao formulário: campos vazios são preenchidos (`fills`);
 * os já preenchidos com valor diferente viram `conflicts` (o usuário decide se sobrescreve).
 */
export function mergeLookup(
  current: FornecedorFormValues,
  lookup: Partial<Record<FornecedorField, string | null>>,
): { fills: Partial<FornecedorFormValues>; conflicts: LookupConflict[] } {
  const fills: Partial<FornecedorFormValues> = {}
  const conflicts: LookupConflict[] = []
  for (const field of FIELDS) {
    if (field === 'cnpj') continue
    const incoming = toField(field, lookup[field])
    if (!incoming) continue
    const now = current[field].trim()
    if (!now) fills[field] = incoming
    else if (now !== incoming) conflicts.push({ field, label: FORNECEDOR_FIELD_LABELS[field], current: now, incoming })
  }
  return { fills, conflicts }
}
