import { useEffect, useSyncExternalStore } from 'react'

/**
 * Último item do breadcrumb definido pela própria página (ex.: "OS #2026-0005" no detalhe),
 * que o menu não conhece. A topbar acrescenta ao trail da navegação.
 */
let current: string | null = null
const listeners = new Set<() => void>()

function set(label: string | null) {
  current = label
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePageCrumb(): string | null {
  return useSyncExternalStore(subscribe, () => current)
}

/** Define o crumb enquanto a página está montada (null = nenhum). */
export function useSetPageCrumb(label: string | null) {
  useEffect(() => {
    set(label)
    return () => set(null)
  }, [label])
}
