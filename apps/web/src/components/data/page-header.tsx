import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  /** Texto pequeno em maiúsculas acima do título (só no mobile, como o título). */
  eyebrow?: string
  description?: string
  /** Conteúdo à esquerda da faixa de ações no desktop (ex.: abas). No mobile vai para a linha de baixo. */
  leading?: ReactNode
  /** Campo de busca à esquerda, na mesma linha das ações (encolhe se faltar espaço). No mobile vai para a linha de baixo. */
  search?: ReactNode
  actions?: ReactNode
}

/** Botão de ação do cabeçalho com rótulo: abaixo de 1280px vira só ícone (o rótulo fica sr-only e no tooltip). */
export const COMPACT_ACTION = 'max-xl:w-9 max-xl:px-0'
export const COMPACT_LABEL = 'max-xl:sr-only'

/**
 * Topo das telas. No desktop o breadcrumb da topbar já mostra a seção e a página, então o título
 * fica só para leitores de tela (sr-only) e a linha tem `leading` à esquerda e as ações à direita.
 * No mobile (sem breadcrumb) o título aparece.
 * Do tablet em diante fica sempre numa linha: as abas rolam na horizontal (sem barra) se não couberem
 * e as ações não quebram (use COMPACT_ACTION/COMPACT_LABEL nos botões com texto).
 */
export function PageHeader({ title, eyebrow, description, leading, search, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 md:flex-nowrap">
      <div className="min-w-0 md:sr-only">
        {eyebrow && <p className="mb-0.5 text-xs font-semibold tracking-widest text-neutral-400 uppercase">{eyebrow}</p>}
        <h1 className="truncate text-2xl font-semibold text-neutral-800">{title}</h1>
        {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
      </div>
      {leading && <div className="scrollbar-none min-w-0 max-md:order-last max-md:w-full md:overflow-x-auto">{leading}</div>}
      {search && <div className="min-w-0 max-md:order-last max-md:w-full md:max-w-sm md:flex-1">{search}</div>}
      {actions && <div className="ml-auto flex shrink-0 flex-wrap items-center justify-end gap-2 md:flex-nowrap">{actions}</div>}
    </div>
  )
}
