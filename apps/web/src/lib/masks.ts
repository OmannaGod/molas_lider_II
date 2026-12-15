import { onlyDigits } from '@molas/shared'

/** Aplica um padrão onde "#" é dígito; para no último dígito disponível. */
function applyPattern(digits: string, pattern: string): string {
  let out = ''
  let i = 0
  for (const ch of pattern) {
    if (i >= digits.length) break
    if (ch === '#') out += digits[i++]
    else out += ch
  }
  return out
}

/** 11222333000181 → 11.222.333/0001-81 (parcial enquanto digita). */
export const formatCnpj = (value: string) => applyPattern(onlyDigits(value).slice(0, 14), '##.###.###/####-##')

/** (11) 3333-4444 ou (11) 98765-4321. */
export function formatPhone(value: string): string {
  const d = onlyDigits(value).slice(0, 11)
  if (!d) return ''
  if (d.length <= 2) return `(${d}`
  return applyPattern(d, d.length === 11 ? '(##) #####-####' : '(##) ####-####')
}

/** 01310100 → 01310-100. */
export const formatCep = (value: string) => applyPattern(onlyDigits(value).slice(0, 8), '#####-###')

/** 12345678909 → 123.456.789-09. */
export const formatCpf = (value: string) => applyPattern(onlyDigits(value).slice(0, 11), '###.###.###-##')

/** RG só com dígitos e X: 8 dígitos e o último pode ser X (x vira X). "39.567.553-x" → "39567553X". */
export function normalizeRg(value: string): string {
  let out = ''
  for (const ch of value.toUpperCase()) {
    if (out.length < 8 && /\d/.test(ch)) out += ch
    else if (out.length === 8 && /[\dX]/.test(ch)) return out + ch
  }
  return out
}

/** RG no padrão SP: 39567553-4 → 39.567.553-4; 12345678x → 12.345.678-X (parcial enquanto digita). */
export function formatRg(value: string): string {
  const v = normalizeRg(value)
  let out = ''
  for (const [i, ch] of [...v].entries()) out += (i === 2 || i === 5 ? '.' : i === 8 ? '-' : '') + ch
  return out
}

/** CPF (pessoa física) ou CNPJ (jurídica), conforme o tipo do cliente; sem tipo, pelo nº de dígitos. */
export function formatDocumento(value: string, tipo?: 'FISICA' | 'JURIDICA'): string {
  const fisica = tipo ? tipo === 'FISICA' : onlyDigits(value).length <= 11
  return fisica ? formatCpf(value) : formatCnpj(value)
}

/** Placa em maiúsculas: antiga ABC1234 → ABC-1234; Mercosul ABC1D23 fica sem hífen. */
export function formatPlaca(value: string): string {
  const v = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7)
  return /^[A-Z]{3}\d{4}$/.test(v) ? `${v.slice(0, 3)}-${v.slice(3)}` : v
}
