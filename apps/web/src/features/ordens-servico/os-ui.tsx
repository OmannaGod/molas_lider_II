import type { StatusPagamento, TipoOs, TipoPagamento } from '@molas/shared'
import { Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { STATUS_PAGAMENTO_CLASS, STATUS_PAGAMENTO_LABEL, TIPO_PAGAMENTO_CLASS, TIPO_PAGAMENTO_LABEL } from './os-format'

export function TipoPagamentoBadge({ tipo }: { tipo: TipoPagamento }) {
  return (
    <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase', TIPO_PAGAMENTO_CLASS[tipo])}>
      {TIPO_PAGAMENTO_LABEL[tipo]}
    </span>
  )
}

/** Até 2 formas lado a lado; 3+ mostra a primeira e "+N" (as demais no balão "Pagamentos"). */
export function TiposPagamentoCell({ tipos, all = false }: { tipos: TipoPagamento[]; all?: boolean }) {
  if (tipos.length === 0) return all ? null : <span className="text-neutral-300">—</span>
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

/** Badge do tipo no detalhe: "Serviço" (esmeralda) ou "Orçamento" (âmbar). */
export function TipoOsBadge({ tipo }: { tipo: TipoOs }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        tipo === 'SERVICO' ? 'border-emerald-300 bg-emerald-100 text-emerald-700' : 'border-amber-300 bg-amber-100 text-amber-700',
      )}
    >
      {tipo === 'SERVICO' ? 'Serviço' : 'Orçamento'}
    </span>
  )
}

export function StatusPagamentoBadge({ status }: { status: StatusPagamento }) {
  return (
    <Badge variant="outline" className={STATUS_PAGAMENTO_CLASS[status]}>
      {STATUS_PAGAMENTO_LABEL[status]}
    </Badge>
  )
}

/** Card de seção do detalhe: barra com título (e badge) à esquerda, ação à direita; conteúdo sem padding. */
export function SectionCard({ title, badge, action, children }: { title: string; badge?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="bg-card overflow-hidden rounded-xl border">
      <div className="flex items-center justify-between gap-2 border-b px-5 py-4">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-neutral-800">{title}</h2>
          {badge}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** Botão "+ Adicionar …" das seções. */
export function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" size="sm" className="h-10 text-xs md:h-8" onClick={onClick}>
      <Plus aria-hidden="true" />
      {label}
    </Button>
  )
}

/** Confirmação na própria linha: "Confirmar? Sim / Não". */
export function InlineConfirm({ onYes, onNo, busy = false }: { onYes: () => void; onNo: () => void; busy?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-neutral-500">Confirmar?</span>
      <Button type="button" variant="link" size="sm" className="text-destructive h-auto p-0 text-xs" disabled={busy} onClick={onYes}>
        Sim
      </Button>
      <Button type="button" variant="link" size="sm" className="text-muted-foreground h-auto p-0 text-xs" disabled={busy} onClick={onNo}>
        Não
      </Button>
    </div>
  )
}

export interface RecordField {
  label: string
  value: ReactNode
  full?: boolean
  className?: string
}

/** Card do mobile: título/subtítulo, badge à direita, campos em 2 colunas e ações embaixo. */
export function RecordCard({ title, subtitle, badge, fields, actions }: { title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; fields: RecordField[]; actions?: ReactNode }) {
  return (
    <div className="bg-card grid gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="grid min-w-0">
          <span className="font-semibold text-neutral-800">{title}</span>
          {subtitle && <span className="text-muted-foreground truncate text-xs">{subtitle}</span>}
        </div>
        {badge && <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">{badge}</div>}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        {fields.map((f) => (
          <div key={f.label} className={cn('grid min-w-0', f.full && 'col-span-2')}>
            <dt className="text-[11px] font-medium tracking-wide text-neutral-400 uppercase">{f.label}</dt>
            <dd className={cn('text-sm break-words text-neutral-800', f.className)}>{f.value}</dd>
          </div>
        ))}
      </dl>
      {actions && <div className="flex items-center gap-2 border-t pt-3">{actions}</div>}
    </div>
  )
}

/** Confirmação no card do mobile: texto + Não / Sim. */
export function CardConfirm({ text = 'Confirmar?', yesLabel = 'Sim', busy = false, onYes, onNo }: { text?: string; yesLabel?: string; busy?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <>
      <span className="mr-auto text-sm text-neutral-600">{text}</span>
      <Button type="button" variant="outline" className="h-10" disabled={busy} onClick={onNo}>
        Não
      </Button>
      <Button type="button" variant="destructive" className="h-10" disabled={busy} onClick={onYes}>
        {yesLabel}
      </Button>
    </>
  )
}

/** Cabeçalho de coluna das tabelas do detalhe (maiúsculas, como no postomolas). */
export const TH = 'h-auto px-4 py-3 text-xs font-semibold tracking-wide whitespace-nowrap text-neutral-500 uppercase'
/** Célula de rótulo do rodapé ("Subtotal", "Total Pago"). */
export const TOTAL_CELL = 'px-4 py-3 text-right text-xs font-semibold tracking-wide text-neutral-500 uppercase'

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="flex items-center justify-center py-8 text-sm text-neutral-400">{children}</p>
}

/** Rodapé dos cards no mobile ("Subtotal", "Total Pago"). */
export function MobileTotal({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-muted/40 flex items-center justify-between border-t px-4 py-3">
      <span className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">{label}</span>
      <span className="font-semibold text-neutral-800 tabular-nums">{value}</span>
    </div>
  )
}
