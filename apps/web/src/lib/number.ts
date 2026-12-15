/**
 * Número digitado em pt-BR → number (NaN se inválido).
 * Vírgula é o separador decimal; com vírgula, pontos são milhar ("1.234,5"). Sem vírgula, o ponto é decimal ("2.5").
 */
export function parseDecimalBR(text: string): number {
  const t = text.trim()
  if (!t) return Number.NaN
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  return /^\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN
}

/** Reais → centavos inteiros (sem resíduo de float). */
export const toCents = (reais: number) => Math.round(reais * 100)

/** Percentual sobre um total em centavos, arredondado meio-para-cima (como o Decimal da API). */
export function percentOfCents(totalCents: number, percent: number): number {
  return Math.floor((totalCents * percent) / 100 + 0.5 + 1e-9)
}
