/**
 * Dinheiro como string decimal ("1234.56"), sem float em nenhum momento.
 * Na digitação, os dígitos são tratados como centavos (estilo caixa registradora).
 */

const onlyDigits = (s: string) => s.replace(/\D/g, '')

/** "123456" → "1234.56"; "" → "". */
export function digitsToDecimal(raw: string): string {
  const digits = onlyDigits(raw)
  if (!digits) return ''
  const trimmed = digits.replace(/^0+/, '').padStart(3, '0')
  return `${trimmed.slice(0, -2)}.${trimmed.slice(-2)}`
}

/** "1234.56" → "123456"; "10.5" → "1050"; "0" → "0"; "" → "". */
export function decimalToDigits(decimal: string): string {
  const value = decimal.trim().replace(/^-/, '')
  if (!value) return ''
  const [int = '0', frac = ''] = value.split('.')
  const digits = `${onlyDigits(int)}${onlyDigits(frac).padEnd(2, '0').slice(0, 2)}`.replace(/^0+/, '')
  return digits || '0'
}

const groupThousands = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** Dígitos (centavos) → texto do campo: "123456" → "1.234,56". */
export function maskBRL(digits: string): string {
  const decimal = digitsToDecimal(digits)
  if (!decimal) return ''
  const [int, frac] = decimal.split('.')
  return `${groupThousands(int)},${frac}`
}

/** Decimal da API → "R$ 1.234,56" (negativo: "-R$ 15,50"). */
export function formatBRL(decimal: string): string {
  const negative = decimal.trim().startsWith('-')
  const text = maskBRL(decimalToDigits(decimal) || '0')
  return `${negative ? '-' : ''}R$ ${text}`
}
