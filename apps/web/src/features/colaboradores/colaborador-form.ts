import { type CepLookup, type Colaborador, type CreateColaboradorInput, isValidCpf, onlyDigits } from '@molas/shared'
import { z } from 'zod'
import { fromIsoDate, toIsoDate } from '@/lib/date'
import { formatCep, formatCpf, formatPhone, formatRg, normalizeRg } from '@/lib/masks'

export interface ColaboradorFormValues {
  nomeCompleto: string
  cpf: string
  rg: string
  dataNascimento: Date | null
  celular: string
  email: string
  cep: string
  rua: string
  numero: string
  bairro: string
}

export const EMPTY_COLABORADOR: ColaboradorFormValues = {
  nomeCompleto: '',
  cpf: '',
  rg: '',
  dataNascimento: null,
  celular: '',
  email: '',
  cep: '',
  rua: '',
  numero: '',
  bairro: '',
}

const text = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`)
/** Vazio passa; preenchido precisa cumprir a regra. */
const optional = (check: (v: string) => boolean, message: string) => z.string().trim().refine((v) => v === '' || check(v), message)

export const colaboradorFormSchema = z.object({
  nomeCompleto: text(150).min(1, 'Obrigatório'),
  cpf: optional((v) => isValidCpf(onlyDigits(v)), 'CPF inválido'),
  rg: text(20),
  dataNascimento: z
    .date({ error: 'Data inválida' })
    .refine((d) => !Number.isNaN(d.getTime()) && d <= new Date(), 'Data inválida')
    .nullable(),
  celular: optional((v) => [10, 11].includes(onlyDigits(v).length), 'Celular incompleto'),
  email: text(150).refine((v) => v === '' || z.email().safeParse(v).success, 'E-mail inválido'),
  cep: optional((v) => onlyDigits(v).length === 8, 'CEP incompleto'),
  rua: text(150),
  numero: text(20),
  bairro: text(100),
})

export function fromColaborador(c: Colaborador): ColaboradorFormValues {
  return {
    nomeCompleto: c.nomeCompleto,
    cpf: c.cpf ? formatCpf(c.cpf) : '',
    rg: c.rg ? formatRg(c.rg) : '',
    dataNascimento: c.dataNascimento ? fromIsoDate(c.dataNascimento) : null,
    celular: c.celular ? formatPhone(c.celular) : '',
    email: c.email ?? '',
    cep: c.cep ? formatCep(c.cep) : '',
    rua: c.rua ?? '',
    numero: c.numero ?? '',
    bairro: c.bairro ?? '',
  }
}

/** Payload da API: CPF, celular e CEP só dígitos; RG dígitos + X; vazio = null; data AAAA-MM-DD. */
export function toColaboradorInput(v: ColaboradorFormValues): CreateColaboradorInput {
  const s = (value: string) => value.trim() || null
  const d = (value: string) => onlyDigits(value) || null
  return {
    nomeCompleto: v.nomeCompleto.trim(),
    cpf: d(v.cpf),
    rg: normalizeRg(v.rg) || null,
    dataNascimento: v.dataNascimento ? toIsoDate(v.dataNascimento) : null,
    celular: d(v.celular),
    email: s(v.email),
    cep: d(v.cep),
    rua: s(v.rua),
    numero: s(v.numero),
    bairro: s(v.bairro),
  }
}

/** Endereço da consulta de CEP: só preenche Rua e Bairro vazios (não sobrescreve o que o usuário digitou). */
export function cepFills(current: ColaboradorFormValues, data: CepLookup): Partial<Pick<ColaboradorFormValues, 'rua' | 'bairro'>> {
  const fills: Partial<Pick<ColaboradorFormValues, 'rua' | 'bairro'>> = {}
  for (const field of ['rua', 'bairro'] as const) {
    const incoming = data[field]?.trim()
    if (incoming && !current[field].trim()) fills[field] = incoming
  }
  return fills
}
