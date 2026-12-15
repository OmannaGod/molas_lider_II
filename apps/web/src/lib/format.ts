const UNITS = ['B', 'KB', 'MB', 'GB']

/** Tamanho legível em pt-BR: 1536 → "1,5 KB". */
export function formatBytes(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit++
  }
  const text = value.toLocaleString('pt-BR', { maximumFractionDigits: unit === 0 ? 0 : 1 })
  return `${text} ${UNITS[unit]}`
}
