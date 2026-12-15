import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageLayoutProps {
  /** Título/ações (normalmente um PageHeader). */
  header: ReactNode
  /** Filtros, busca, totais: ficam fixos acima do conteúdo. */
  toolbar?: ReactNode
  /** Rodapé fixo (ex.: paginação), sempre visível. */
  footer?: ReactNode
  /** Corpo que rola internamente (tabela, árvore). */
  children: ReactNode
  /**
   * 'scroll' (padrão): o próprio corpo rola (árvore, listas).
   * 'fill': o corpo só ocupa a altura e o filho cuida da rolagem (DataTable com cabeçalho fixo).
   */
  content?: 'scroll' | 'fill'
  className?: string
}

/**
 * Página que cabe na altura da tela: cabeçalho, toolbar e rodapé fixos; só o corpo rola,
 * sem barra de rolagem visível. A página inteira nunca rola.
 */
export function PageLayout({ header, toolbar, footer, children, content = 'scroll', className }: PageLayoutProps) {
  return (
    <section className={cn('flex h-full min-h-0 flex-col gap-4', className)}>
      <div className="shrink-0">{header}</div>
      {toolbar && <div className="grid shrink-0 gap-3">{toolbar}</div>}
      <div
        data-slot="page-content"
        className={cn('min-h-0 flex-1', content === 'scroll' ? 'scrollbar-none overflow-y-auto' : 'flex flex-col')}
      >
        {children}
      </div>
      {footer && <div className="shrink-0">{footer}</div>}
    </section>
  )
}
