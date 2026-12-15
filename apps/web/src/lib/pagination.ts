export const DEFAULT_PAGE_SIZE = 20

export type PageItem = number | 'ellipsis'

export function totalPages(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize))
}

/** Mantém a página entre 1 e a última página existente. */
export function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(Math.max(1, page), totalPages(total, pageSize))
}

/**
 * Números de página com reticências: sempre a primeira, a última e a atual ± 1.
 * Nunca usa reticências para esconder uma única página.
 */
export function pageRange(current: number, total: number): PageItem[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  let start = Math.max(2, current - 1)
  let end = Math.min(total - 1, current + 1)
  if (current <= 3) {
    start = 2
    end = Math.max(end, 3)
  }
  if (current >= total - 2) {
    end = total - 1
    start = Math.min(start, total - 2)
  }

  const items: PageItem[] = [1]
  if (start > 2) items.push(start === 3 ? 2 : 'ellipsis')
  for (let p = start; p <= end; p++) items.push(p)
  if (end < total - 1) items.push(end === total - 2 ? total - 1 : 'ellipsis')
  items.push(total)
  return items
}

/** "Mostrando 21–40 de 95". */
export function rangeLabel(page: number, pageSize: number, total: number): string {
  if (total === 0) return 'Nenhum registro'
  const from = (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)
  return `Mostrando ${from}–${to} de ${total}`
}
