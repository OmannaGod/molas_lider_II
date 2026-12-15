import type { ReactNode } from 'react'

interface PageHeaderProps {
  /** Linha pequena acima do título (ex.: "Administração"). */
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}

/** Cabeçalho das telas (visual do postomolas): eyebrow + título à esquerda, ações à direita. */
export function PageHeader({ eyebrow, title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-0.5 text-xs font-semibold tracking-widest text-neutral-400 uppercase">{eyebrow}</p>}
        <h1 className="font-display truncate text-2xl font-semibold text-neutral-800">{title}</h1>
        {description && <p className="text-muted-foreground mt-1 text-sm">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}
