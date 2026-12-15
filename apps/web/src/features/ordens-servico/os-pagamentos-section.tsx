import type { Pagamento } from '@molas/shared'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatIsoDateBR } from '@/lib/date'
import { STATUS_PAGAMENTO_CLASS, STATUS_PAGAMENTO_LABEL, TIPO_PAGAMENTO_LABEL, brl } from './os-format'
import { Section, StatusPagamentoBadge } from './os-ui'
import { cn } from '@/lib/utils'

interface OsPagamentosSectionProps {
  pagamentos: Pagamento[]
  totalPago: number
  canEdit: boolean
  onAdd: () => void
  onToggleStatus: (p: Pagamento) => void
  onRemove: (p: Pagamento) => void
}

const taxa = (p: Pagamento) => (p.taxaPercentual != null ? `${String(p.taxaPercentual).replace('.', ',')}%` : '—')

/** Status clicável (pendente/vencido ⇄ pago) para quem pode editar. */
function StatusButton({ p, canEdit, onToggle }: { p: Pagamento; canEdit: boolean; onToggle: (p: Pagamento) => void }) {
  if (!canEdit) return <StatusPagamentoBadge status={p.status} />
  return (
    <button
      type="button"
      title={p.status === 'PAGO' ? 'Marcar como pendente' : 'Marcar como pago'}
      onClick={() => onToggle(p)}
      className={cn('rounded-md border px-2 py-0.5 text-xs font-medium transition-opacity hover:opacity-80', STATUS_PAGAMENTO_CLASS[p.status])}
    >
      {p.status === 'PAGO' ? '✓ ' : ''}
      {STATUS_PAGAMENTO_LABEL[p.status]}
    </button>
  )
}

/** Pagamentos lançados (1 linha por parcela), status e total pago (Σ líquido dos pagos). */
export function OsPagamentosSection({ pagamentos, totalPago, canEdit, onAdd, onToggleStatus, onRemove }: OsPagamentosSectionProps) {
  const remover = (p: Pagamento) => (
    <Button type="button" size="icon" variant="ghost" className="text-destructive size-8" aria-label={`Remover pagamento ${TIPO_PAGAMENTO_LABEL[p.tipo]} ${p.parcelaNumero}/${p.parcelaTotal}`} onClick={() => onRemove(p)}>
      <Trash2 aria-hidden="true" />
    </Button>
  )
  return (
    <Section
      title="Pagamentos"
      actions={
        canEdit && (
          <Button type="button" size="sm" variant="outline" onClick={onAdd}>
            <Plus aria-hidden="true" /> Adicionar pagamento
          </Button>
        )
      }
    >
      {pagamentos.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-sm">Nenhum pagamento registrado.</p>
      ) : (
        <>
          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Parcela</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Taxa</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="text-right">Valor líquido</TableHead>
                <TableHead>Status</TableHead>
                {canEdit && <TableHead className="w-12"><span className="sr-only">Ações</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagamentos.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{TIPO_PAGAMENTO_LABEL[p.tipo]}</TableCell>
                  <TableCell className="tabular-nums">{p.parcelaNumero}/{p.parcelaTotal}</TableCell>
                  <TableCell className="tabular-nums">{p.vencimento ? formatIsoDateBR(p.vencimento) : '—'}</TableCell>
                  <TableCell className="tabular-nums">{taxa(p)}</TableCell>
                  <TableCell className="text-right tabular-nums">{brl(p.valor)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{brl(p.valorLiquido)}</TableCell>
                  <TableCell><StatusButton p={p} canEdit={canEdit} onToggle={onToggleStatus} /></TableCell>
                  {canEdit && <TableCell className="text-right">{remover(p)}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={5} className="text-xs font-semibold uppercase">Total pago</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{brl(totalPago)}</TableCell>
                <TableCell colSpan={canEdit ? 2 : 1} />
              </TableRow>
            </TableFooter>
          </Table>

          <ul className="grid gap-2 md:hidden" aria-label="Pagamentos">
            {pagamentos.map((p) => (
              <li key={p.id} className="grid gap-1 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {TIPO_PAGAMENTO_LABEL[p.tipo]} <span className="text-muted-foreground text-xs">Parcela {p.parcelaNumero}/{p.parcelaTotal}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{brl(p.valorLiquido)}</span>
                </div>
                <span className="text-muted-foreground text-xs tabular-nums">
                  Venc. {p.vencimento ? formatIsoDateBR(p.vencimento) : '—'} · Taxa {taxa(p)} · Valor {brl(p.valor)}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <StatusButton p={p} canEdit={canEdit} onToggle={onToggleStatus} />
                  {canEdit && remover(p)}
                </div>
              </li>
            ))}
            <li className="flex justify-between px-1 pt-1 text-sm font-semibold">
              <span>Total pago</span>
              <span className="tabular-nums">{brl(totalPago)}</span>
            </li>
          </ul>
        </>
      )}
    </Section>
  )
}
