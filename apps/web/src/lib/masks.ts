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
