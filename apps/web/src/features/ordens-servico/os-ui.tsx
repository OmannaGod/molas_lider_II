import type { StatusPagamento, TipoOs, TipoPagamento } from '@molas/shared'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { STATUS_PAGAMENTO_CLASS, STATUS_PAGAMENTO_LABEL, TIPO_OS_LABEL, TIPO_PAGAMENTO_CLASS, TIPO_PAGAMENTO_LABEL } from './os-format'

export function TipoPagamentoBadge({ tipo }: { tipo: TipoPagamento }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase', TIPO_PAGAMENTO_CLASS[tipo])}>
      {TIPO_PAGAMENTO_LABEL[tipo]}
    </span>
  )
}

/** Até 2 formas lado a lado; 3+ mostra a primeira e "+N" (as demais no tooltip). */
export function TiposPagamentoCell({ tipos, all = false }: { tipos: TipoPagamento[]; all?: boolean }) {
  if (tipos.length === 0) return <span className="text-muted-foreground">—</span>
  if (all || tipos.length <= 2) {
    return (
      <span className="flex flex-wrap gap-1">
        {tipos.map((t) => (
          <TipoPagamentoBadge key={t} tipo={t} />
        ))}
      </span>
    )
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="flex items-center gap-1" tabIndex={0}>
          <TipoPagamentoBadge tipo={tipos[0]!} />
          <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-[10px] font-semibold">+{tipos.length - 1}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent className="grid gap-1">
        <span className="text-xs font-semibold">Pagamentos</span>
        {tipos.map((t) => (
          <TipoPagamentoBadge key={t} tipo={t} />
        ))}
      </TooltipContent>
    </Tooltip>
  )
}

export function TipoOsBadge({ tipo }: { tipo: TipoOs }) {
  return (
    <Badge variant="outline" className={cn(tipo === 'SERVICO' ? 'border-success/40 bg-success/10 text-success' : 'border-warning/40 bg-warning/10 text-warning')}>
      {TIPO_OS_LABEL[tipo]}
    </Badge>
  )
}

export function StatusPagamentoBadge({ status }: { status: StatusPagamento }) {
  return (
    <Badge variant="outline" className={STATUS_PAGAMENTO_CLASS[status]}>
      {STATUS_PAGAMENTO_LABEL[status]}
    </Badge>
  )
}

/** Card de seção do detalhe (título, ações à direita, conteúdo). */
export function Section({ title, badge, actions, children, className }: { title: string; badge?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cn('bg-card grid gap-4 rounded-xl border p-4 md:p-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold">{title}</h2>
          {badge}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}
