import type { OsServico } from '@molas/shared'
import { Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { brl, formatQtd } from './os-format'
import { AddButton, CardConfirm, EmptyRow, InlineConfirm, MobileTotal, RecordCard, SectionCard, TH, TOTAL_CELL } from './os-ui'

type Item = Omit<OsServico, 'solda'> & { solda?: boolean }

interface OsItemsSectionProps {
  kind: 'servico' | 'material'
  items: Item[]
  subtotal: number
  onAdd: () => void
  onEdit: (item: Item) => void
  onRemove: (item: Item) => Promise<void>
}

/** Serviços (com solda) ou materiais da OS: tabela no desktop, cards no mobile, subtotal; remover confirma na linha. */
export function OsItemsSection({ kind, items, subtotal, onAdd, onEdit, onRemove }: OsItemsSectionProps) {
  const servico = kind === 'servico'
  const title = servico ? 'Serviços' : 'Materiais'
  const nome = servico ? 'serviço' : 'material'
  const [deleting, setDeleting] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const remover = (i: Item) => {
    if (busy) return
    setBusy(true)
    void onRemove(i).finally(() => {
      setBusy(false)
      setDeleting(null)
    })
  }

  return (
    <SectionCard title={title} action={<AddButton label={servico ? 'Adicionar Serviço' : 'Adicionar Material'} onClick={onAdd} />}>
      {items.length === 0 ? (
        <EmptyRow>{servico ? 'Nenhum serviço adicionado' : 'Nenhum material adicionado'}</EmptyRow>
      ) : (
        <>
          <div className="md:hidden">
            <ul className="bg-muted/40 grid gap-3 p-3" aria-label={title}>
              {items.map((i) => (
                <li key={i.id}>
                  <RecordCard
                    title={`Qtd ${formatQtd(i.quantidade)}`}
                    badge={
                      <>
                        {servico && i.solda && <SoldaBadge />}
                        <span className="text-sm font-semibold whitespace-nowrap text-neutral-800 tabular-nums">{brl(i.valorTotal)}</span>
                      </>
                    }
                    fields={[
                      { label: 'Descrição', value: i.descricao.toUpperCase(), full: true },
                      { label: 'Valor Unit.', value: brl(i.valorUnitario), className: 'text-neutral-700 tabular-nums' },
                    ]}
                    actions={
                      deleting === i.id ? (
                        <CardConfirm busy={busy} onYes={() => remover(i)} onNo={() => setDeleting(null)} />
                      ) : (
                        <>
                          <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => onEdit(i)}>
                            <Pencil aria-hidden="true" />
                            Editar
                          </Button>
                          <Button type="button" variant="outline" size="icon" className="text-destructive size-10" title="Remover" aria-label={`Remover ${nome} ${i.descricao}`} onClick={() => setDeleting(i.id)}>
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </>
                      )
                    }
                  />
                </li>
              ))}
            </ul>
            <MobileTotal label="Subtotal" value={brl(subtotal)} />
          </div>

          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className={TH}>Qtd</TableHead>
                <TableHead className={cn(TH, 'w-full')}>Descrição</TableHead>
                {servico && <TableHead className={cn(TH, 'text-center')}>Solda</TableHead>}
                <TableHead className={cn(TH, 'text-right')}>Valor Unit.</TableHead>
                <TableHead className={cn(TH, 'text-right')}>Valor Total</TableHead>
                <TableHead className={TH}>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="px-4 py-3 text-neutral-700 tabular-nums">{formatQtd(i.quantidade)}</TableCell>
                  <TableCell className="px-4 py-3 whitespace-normal text-neutral-800">{i.descricao.toUpperCase()}</TableCell>
                  {servico && <TableCell className="px-4 py-3 text-center">{i.solda ? <SoldaBadge /> : <span className="text-xs text-neutral-300">—</span>}</TableCell>}
                  <TableCell className="px-4 py-3 text-right text-neutral-700 tabular-nums">{brl(i.valorUnitario)}</TableCell>
                  <TableCell className="px-4 py-3 text-right font-medium text-neutral-800 tabular-nums">{brl(i.valorTotal)}</TableCell>
                  <TableCell className="px-4 py-3">
                    {deleting === i.id ? (
                      <InlineConfirm busy={busy} onYes={() => remover(i)} onNo={() => setDeleting(null)} />
                    ) : (
                      <span className="flex items-center gap-1">
                        <Button type="button" size="icon" variant="ghost" className="hover:text-primary hover:bg-primary/10 size-7 text-neutral-400" title="Editar" aria-label={`Editar ${nome} ${i.descricao}`} onClick={() => onEdit(i)}>
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="hover:text-destructive hover:bg-destructive/10 size-7 text-neutral-400" title="Remover" aria-label={`Remover ${nome} ${i.descricao}`} onClick={() => setDeleting(i.id)}>
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="bg-muted/50">
                <TableCell colSpan={servico ? 4 : 3} className={TOTAL_CELL}>
                  Subtotal
                </TableCell>
                <TableCell className="px-4 py-3 text-right font-semibold text-neutral-800 tabular-nums">{brl(subtotal)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          </Table>
        </>
      )}
    </SectionCard>
  )
}

function SoldaBadge() {
  return <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">Solda</span>
}
