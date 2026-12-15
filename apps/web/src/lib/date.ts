import { format, isValid, parse } from 'date-fns'

export const DATE_BR = 'dd/MM/yyyy'

/** "dd/MM/yyyy" → Date; null se incompleta ou inexistente (ex.: 31/02). */
export function parseDateBR(text: string): Date | null {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return null
  const date = parse(text, DATE_BR, new Date())
  return isValid(date) ? date : null
}

export function formatDateBR(date: Date): string {
  return format(date, DATE_BR)
}

/** Mantém só dígitos (máx. 8) e insere as barras: "05032026" → "05/03/2026". */
export function maskDateBR(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}

const ISO_DATE = 'yyyy-MM-dd'

/** Date → "AAAA-MM-DD" no fuso local (sem deslocar o dia). */
export function toIsoDate(date: Date): string {
  return format(date, ISO_DATE)
}

/** "AAAA-MM-DD" → Date local (meia-noite); null se inválida. */
export function fromIsoDate(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const date = parse(text, ISO_DATE, new Date())
  return isValid(date) ? date : null
}

/** "2026-03-05" → "05/03/2026" (vazio se inválida). */
export function formatIsoDateBR(text: string): string {
  const date = fromIsoDate(text)
  return date ? formatDateBR(date) : ''
}
