import type { Pagamento } from '@molas/shared'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatIsoDateBR } from '@/lib/date'
import { cn } from '@/lib/utils'
import { TIPO_PAGAMENTO_LABEL, brl } from './os-format'
import { AddButton, CardConfirm, EmptyRow, InlineConfirm, MobileTotal, RecordCard, SectionCard, TH, TOTAL_CELL } from './os-ui'

interface OsPagamentosSectionProps {
  pagamentos: Pagamento[]
  totalPago: number
  onAdd: () => void
  onRemove: (p: Pagamento) => Promise<void>
}

const taxa = (p: Pagamento) => (p.taxaPercentual != null ? `${String(p.taxaPercentual).replace('.', ',')}%` : '—')
const data = (iso: string | null) => (iso ? formatIsoDateBR(iso) : '—')

/** Pagamentos lançados (1 linha por parcela) e Total Pago (soma de todos, como no postomolas). O status é controlado em Cobranças. */
export function OsPagamentosSection({ pagamentos, totalPago, onAdd, onRemove }: OsPagamentosSectionProps) {
  const [deleting, setDeleting] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const remover = (p: Pagamento) => {
    if (busy) return
    setBusy(true)
    void onRemove(p).finally(() => {
      setBusy(false)
      setDeleting(null)
    })
  }
  const label = (p: Pagamento) => `${TIPO_PAGAMENTO_LABEL[p.tipo]} ${p.parcelaNumero}/${p.parcelaTotal}`

  return (
    <SectionCard title="Pagamentos" action={<AddButton label="Adicionar Pagamento" onClick={onAdd} />}>
      {pagamentos.length === 0 ? (
        <EmptyRow>Nenhum pagamento registrado</EmptyRow>
      ) : (
        <>
          <div className="md:hidden">
            <ul className="bg-muted/40 grid gap-3 p-3" aria-label="Pagamentos">
              {pagamentos.map((p) => (
                <li key={p.id}>
                  <RecordCard
                    title={TIPO_PAGAMENTO_LABEL[p.tipo]}
                    subtitle={`Parcela ${p.parcelaNumero}/${p.parcelaTotal}`}
                    badge={<span className="text-sm font-semibold whitespace-nowrap text-neutral-800 tabular-nums">{brl(p.valorLiquido)}</span>}
                    fields={[
                      { label: 'Vencimento', value: data(p.vencimento) },
                      { label: 'Taxa', value: taxa(p) },
                      { label: 'Valor', value: brl(p.valor) },
                      { label: 'Valor líquido', value: brl(p.valorLiquido), className: 'font-semibold' },
                    ]}
                    actions={
                      deleting === p.id ? (
                        <CardConfirm busy={busy} onYes={() => remover(p)} onNo={() => setDeleting(null)} />
                      ) : (
                        <Button type="button" variant="outline" size="icon" className="text-destructive ml-auto size-10" title="Remover" aria-label={`Remover pagamento ${label(p)}`} onClick={() => setDeleting(p.id)}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      )
                    }
                  />
                </li>
              ))}
            </ul>
            <MobileTotal label="Total Pago" value={brl(totalPago)} />
          </div>

          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className={TH}>Tipo</TableHead>
                <TableHead className={TH}>Parcela</TableHead>
                <TableHead className={TH}>Vencimento</TableHead>
                <TableHead className={cn(TH, 'text-right')}>Taxa</TableHead>
                <TableHead className={cn(TH, 'text-right')}>Valor</TableHead>
                <TableHead className={cn(TH, 'text-right')}>Valor Líquido</TableHead>
                <TableHead className={TH}>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagamentos.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="px-4 py-3 font-medium text-neutral-800">{TIPO_PAGAMENTO_LABEL[p.tipo]}</TableCell>
                  <TableCell className="px-4 py-3 text-xs text-neutral-600 tabular-nums">
                    {p.parcelaNumero}/{p.parcelaTotal}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-neutral-700 tabular-nums">{data(p.vencimento)}</TableCell>
                  <TableCell className="px-4 py-3 text-right text-neutral-700 tabular-nums">{taxa(p)}</TableCell>
                  <TableCell className="px-4 py-3 text-right text-neutral-700 tabular-nums">{brl(p.valor)}</TableCell>
                  <TableCell className="px-4 py-3 text-right font-medium text-neutral-800 tabular-nums">{brl(p.valorLiquido)}</TableCell>
                  <TableCell className="px-4 py-3">
                    {deleting === p.id ? (
                      <InlineConfirm busy={busy} onYes={() => remover(p)} onNo={() => setDeleting(null)} />
                    ) : (
                      <Button type="button" size="icon" variant="ghost" className="hover:text-destructive hover:bg-destructive/10 size-7 text-neutral-400" title="Remover" aria-label={`Remover pagamento ${label(p)}`} onClick={() => setDeleting(p.id)}>
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="bg-muted/50">
                <TableCell colSpan={4} className={TOTAL_CELL}>
                  Total Pago
                </TableCell>
                <TableCell colSpan={2} className="px-4 py-3 text-right font-semibold text-neutral-800 tabular-nums">
                  {brl(totalPago)}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </>
      )}
    </SectionCard>
  )
}
