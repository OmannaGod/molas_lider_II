import type { PaginationMeta } from '@molas/shared'
import { useEffect } from 'react'

/** Se a página da URL passou do fim (ex.: após excluir o último item), volta para a última válida. */
export function useClampPage(meta: PaginationMeta | undefined, page: number, goTo: (page: number) => void) {
  useEffect(() => {
    if (!meta) return
    const last = Math.max(1, meta.totalPages)
    if (page > last) goTo(last)
  }, [meta, page, goTo])
}
