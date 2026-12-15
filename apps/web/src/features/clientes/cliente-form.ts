import {
  type CepLookup,
  type Cliente,
  type CnpjLookup,
  type CreateClienteInput,
  REGIMES_TRIBUTARIOS,
  type RegimeTributario,
  type TipoCliente,
  UFS,
  isValidCnpj,
  isValidCpf,
  onlyDigits,
} from '@molas/shared'
import { z } from 'zod'
import { formatCep, formatDocumento, formatPhone } from '@/lib/masks'

export interface ClienteFormValues {
  tipo: TipoCliente
  documento: string
  nome: string
  razaoSocial: string
  inscricaoEstadual: string
  inscricaoMunicipal: string
  telefone: string
  email: string
  cep: string
  rua: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
  codigoMunicipioIbge: string
  /** '' = não informado. */
  regimeTributario: string
  /** '1' contribuinte, '2' isento, '9' não contribuinte. */
  indicadorIe: string
  simplesNacional: boolean
  retemIss: boolean
  consumidorFinal: boolean
}

/** Campos de texto que a consulta de CNPJ/CEP pode preencher. */
type TextField = Exclude<keyof ClienteFormValues, 'tipo' | 'simplesNacional' | 'retemIss' | 'consumidorFinal'>

export const EMPTY_CLIENTE: ClienteFormValues = {
  tipo: 'JURIDICA',
  documento: '',
  nome: '',
  razaoSocial: '',
  inscricaoEstadual: '',
  inscricaoMunicipal: '',
  telefone: '',
  email: '',
  cep: '',
  rua: '',
  numero: '',
  complemento: '',
  bairro: '',
  cidade: '',
  uf: '',
  codigoMunicipioIbge: '',
  regimeTributario: '',
  indicadorIe: '9',
  simplesNacional: false,
  retemIss: false,
  consumidorFinal: false,
}

export const TIPO_LABELS: Record<TipoCliente, string> = { JURIDICA: 'Jurídica', FISICA: 'Física' }

export const REGIME_OPTIONS = [
  { value: 'SIMPLES', label: 'Simples Nacional' },
  { value: 'PRESUMIDO', label: 'Lucro Presumido' },
  { value: 'REAL', label: 'Lucro Real' },
] satisfies { value: RegimeTributario; label: string }[]

export const INDICADOR_IE_OPTIONS = [
  { value: '9', label: '9 — Não contribuinte' },
  { value: '1', label: '1 — Contribuinte de ICMS' },
  { value: '2', label: '2 — Contribuinte isento de IE' },
]

const LOOKUP_LABELS: Partial<Record<TextField, string>> = {
  nome: 'Nome',
  razaoSocial: 'Razão social',
  telefone: 'Telefone',
  email: 'E-mail',
  cep: 'CEP',
  rua: 'Logradouro',
  numero: 'Número',
  complemento: 'Complemento',
  bairro: 'Bairro',
  cidade: 'Cidade',
  uf: 'UF',
  codigoMunicipioIbge: 'Código IBGE',
}

const text = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`)
/** Vazio passa; preenchido precisa cumprir a regra. */
const optional = (check: (v: string) => boolean, message: string) => z.string().trim().refine((v) => v === '' || check(v), message)

export const clienteFormSchema = z
  .object({
    tipo: z.enum(['FISICA', 'JURIDICA']),
    documento: z.string().trim(),
    nome: text(150).min(1, 'Obrigatório'),
    razaoSocial: text(150),
    inscricaoEstadual: text(30),
    inscricaoMunicipal: text(30),
    telefone: optional((v) => [10, 11].includes(onlyDigits(v).length), 'Telefone incompleto'),
    email: text(150).refine((v) => v === '' || z.email().safeParse(v).success, 'E-mail inválido'),
    cep: optional((v) => onlyDigits(v).length === 8, 'CEP incompleto'),
    rua: text(150),
    numero: text(20),
    complemento: text(100),
    bairro: text(100),
    cidade: text(100),
    uf: optional((v) => (UFS as readonly string[]).includes(v.toUpperCase()), 'UF inválida'),
    codigoMunicipioIbge: optional((v) => /^\d{7}$/.test(v), 'Código IBGE tem 7 dígitos'),
    regimeTributario: z.string(),
    indicadorIe: z.string().refine((v) => ['1', '2', '9'].includes(v), 'Indicador inválido'),
    simplesNacional: z.boolean(),
    retemIss: z.boolean(),
    consumidorFinal: z.boolean(),
  })
  .superRefine((v, ctx) => {
    // Mesmas regras da API (clienteRuleIssues): PJ exige razão social; documento conforme o tipo.
    if (v.tipo === 'JURIDICA' && !v.razaoSocial) ctx.addIssue({ code: 'custom', path: ['razaoSocial'], message: 'Obrigatório' })
    if (v.documento) {
      if (v.tipo === 'JURIDICA' && !isValidCnpj(v.documento)) ctx.addIssue({ code: 'custom', path: ['documento'], message: 'CNPJ inválido' })
      if (v.tipo === 'FISICA' && !(onlyDigits(v.documento).length === 11 && isValidCpf(onlyDigits(v.documento)))) {
        ctx.addIssue({ code: 'custom', path: ['documento'], message: 'CPF inválido' })
      }
    }
  })

/** Formata o valor vindo da API/consulta para o campo do formulário. */
function toField(field: TextField, value: string | null | undefined, tipo: TipoCliente): string {
  if (!value) return ''
  if (field === 'documento') return formatDocumento(value, tipo)
  if (field === 'cep') return formatCep(value)
  if (field === 'telefone') return formatPhone(value)
  if (field === 'uf') return value.toUpperCase()
  return value.trim()
}

export function fromCliente(c: Cliente): ClienteFormValues {
  const t = (field: TextField, value: string | null) => toField(field, value, c.tipo)
  return {
    tipo: c.tipo,
    documento: t('documento', c.documento),
    nome: c.nome,
    razaoSocial: t('razaoSocial', c.razaoSocial),
    inscricaoEstadual: t('inscricaoEstadual', c.inscricaoEstadual),
    inscricaoMunicipal: t('inscricaoMunicipal', c.inscricaoMunicipal),
    telefone: t('telefone', c.telefone),
    email: t('email', c.email),
    cep: t('cep', c.cep),
    rua: t('rua', c.rua),
    numero: t('numero', c.numero),
    complemento: t('complemento', c.complemento),
    bairro: t('bairro', c.bairro),
    cidade: t('cidade', c.cidade),
    uf: t('uf', c.uf),
    codigoMunicipioIbge: t('codigoMunicipioIbge', c.codigoMunicipioIbge),
    regimeTributario: c.regimeTributario ?? '',
    indicadorIe: String(c.indicadorIe),
    simplesNacional: c.simplesNacional,
    retemIss: c.retemIss,
    consumidorFinal: c.consumidorFinal,
  }
}

/** Payload da API: documento, telefone e CEP só dígitos; vazio = null; PF sem razão social nem inscrições. */
export function toClienteInput(v: ClienteFormValues): CreateClienteInput {
  const s = (value: string) => value.trim() || null
  const d = (value: string) => onlyDigits(value) || null
  const pj = v.tipo === 'JURIDICA'
  return {
    tipo: v.tipo,
    nome: v.nome.trim(),
    razaoSocial: pj ? s(v.razaoSocial) : null,
    documento: d(v.documento),
    inscricaoEstadual: pj ? s(v.inscricaoEstadual) : null,
    inscricaoMunicipal: pj ? s(v.inscricaoMunicipal) : null,
    telefone: d(v.telefone),
    email: s(v.email),
    cep: d(v.cep),
    rua: s(v.rua),
    numero: s(v.numero),
    complemento: s(v.complemento),
    bairro: s(v.bairro),
    cidade: s(v.cidade),
    uf: s(v.uf)?.toUpperCase() ?? null,
    codigoMunicipioIbge: d(v.codigoMunicipioIbge),
    regimeTributario: (REGIMES_TRIBUTARIOS as readonly string[]).includes(v.regimeTributario) ? (v.regimeTributario as RegimeTributario) : null,
    indicadorIe: Number(v.indicadorIe) as 1 | 2 | 9,
    simplesNacional: v.simplesNacional,
    retemIss: v.retemIss,
    consumidorFinal: v.consumidorFinal,
  }
}

/** Campos do formulário que a consulta de CNPJ preenche (nome = fantasia, ou a razão social). */
export function cnpjLookupFields(l: CnpjLookup): Partial<Record<TextField, string | null>> {
  const { cnpj: _cnpj, nomeFantasia, situacaoCadastral: _s, existingClienteId: _e, ...rest } = l
  return { ...rest, nome: nomeFantasia || l.razaoSocial }
}

export function cepLookupFields(l: CepLookup): Partial<Record<TextField, string | null>> {
  return l
}

export interface LookupConflict {
  field: TextField
  label: string
  current: string
  incoming: string
}

/**
 * Junta o resultado de uma consulta (CNPJ/CEP) ao formulário: campos vazios são preenchidos (`fills`);
 * os já preenchidos com valor diferente viram `conflicts` (o usuário decide se sobrescreve).
 */
export function mergeLookup(
  current: ClienteFormValues,
  lookup: Partial<Record<TextField, string | null>>,
): { fills: Partial<Record<TextField, string>>; conflicts: LookupConflict[] } {
  const fills: Partial<Record<TextField, string>> = {}
  const conflicts: LookupConflict[] = []
  for (const field of Object.keys(LOOKUP_LABELS) as TextField[]) {
    const incoming = toField(field, lookup[field], current.tipo)
    if (!incoming) continue
    const now = current[field].trim()
    if (!now) fills[field] = incoming
    else if (now !== incoming) conflicts.push({ field, label: LOOKUP_LABELS[field] ?? field, current: now, incoming })
  }
  return { fills, conflicts }
}
