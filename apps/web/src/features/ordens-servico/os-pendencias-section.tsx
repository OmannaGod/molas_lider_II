import type { Pendencia } from '@molas/shared'
import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatIsoDateBR } from '@/lib/date'
import { cn } from '@/lib/utils'
import { AddButton, CardConfirm, EmptyRow, InlineConfirm, RecordCard, SectionCard, TH } from './os-ui'

interface OsPendenciasSectionProps {
  pendencias: Pendencia[]
  onAdd: () => void
  onEdit: (p: Pendencia) => void
  onToggle: (p: Pendencia) => void
  onRemove: (p: Pendencia) => Promise<void>
}

const statusClass = (realizado: boolean) =>
  realizado ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'

/** Status clicável: Pendente ⇄ ✓ Realizado. */
function StatusChip({ p, onToggle, card = false }: { p: Pendencia; onToggle: (p: Pendencia) => void; card?: boolean }) {
  const realizado = p.status === 'REALIZADO'
  return (
    <button
      type="button"
      title="Clique para alternar status"
      onClick={() => onToggle(p)}
      className={cn(
        'inline-flex items-center gap-1.5 border font-semibold transition-colors',
        card ? 'h-10 flex-1 justify-center rounded-lg px-3 text-sm font-medium' : 'rounded-full px-2.5 py-1 text-xs',
        statusClass(realizado),
      )}
    >
      {realizado && <Check className={card ? 'size-4' : 'size-3'} aria-hidden="true" />}
      {realizado ? 'Realizado' : 'Pendente'}
    </button>
  )
}

/** Pendências da OS: chip "N pendente(s)", status clicável, editar/remover (remover confirma na linha). */
export function OsPendenciasSection({ pendencias, onAdd, onEdit, onToggle, onRemove }: OsPendenciasSectionProps) {
  const [deleting, setDeleting] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const remover = (p: Pendencia) => {
    if (busy) return
    setBusy(true)
    void onRemove(p).finally(() => {
      setBusy(false)
      setDeleting(null)
    })
  }
  const abertas = pendencias.filter((p) => p.status === 'PENDENTE').length
  const data = (p: Pendencia) => (p.dataRetorno ? formatIsoDateBR(p.dataRetorno) : '—')

  return (
    <SectionCard
      title="Pendências"
      badge={
        abertas > 0 && (
          <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
            {abertas} pendente{abertas > 1 ? 's' : ''}
          </span>
        )
      }
      action={<AddButton label="Adicionar Pendência" onClick={onAdd} />}
    >
      {pendencias.length === 0 ? (
        <EmptyRow>Nenhuma pendência registrada</EmptyRow>
      ) : (
        <>
          <ul className="bg-muted/40 grid gap-3 p-3 md:hidden" aria-label="Pendências">
            {pendencias.map((p) => (
              <li key={p.id}>
                <RecordCard
                  title={data(p)}
                  subtitle="Data Retorno"
                  fields={[{ label: 'Descrição', value: p.descricao, full: true }]}
                  actions={
                    deleting === p.id ? (
                      <CardConfirm busy={busy} onYes={() => remover(p)} onNo={() => setDeleting(null)} />
                    ) : (
                      <>
                        <StatusChip p={p} onToggle={onToggle} card />
                        <Button type="button" variant="outline" size="icon" className="size-10" title="Editar" aria-label={`Editar pendência ${p.descricao}`} onClick={() => onEdit(p)}>
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button type="button" variant="outline" size="icon" className="text-destructive size-10" title="Remover" aria-label={`Remover pendência ${p.descricao}`} onClick={() => setDeleting(p.id)}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </>
                    )
                  }
                />
              </li>
            ))}
          </ul>

          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className={cn(TH, 'w-full')}>Descrição</TableHead>
                <TableHead className={TH}>Data Retorno</TableHead>
                <TableHead className={TH}>Status</TableHead>
                <TableHead className={TH}>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pendencias.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="px-4 py-3 whitespace-normal text-neutral-800">{p.descricao}</TableCell>
                  <TableCell className="px-4 py-3 text-neutral-700 tabular-nums">{data(p)}</TableCell>
                  <TableCell className="px-4 py-3">
                    <StatusChip p={p} onToggle={onToggle} />
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    {deleting === p.id ? (
                      <InlineConfirm busy={busy} onYes={() => remover(p)} onNo={() => setDeleting(null)} />
                    ) : (
                      <span className="flex items-center gap-1">
                        <Button type="button" size="icon" variant="ghost" className="hover:text-primary hover:bg-primary/10 size-7 text-neutral-400" title="Editar" aria-label={`Editar pendência ${p.descricao}`} onClick={() => onEdit(p)}>
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" className="hover:text-destructive hover:bg-destructive/10 size-7 text-neutral-400" title="Remover" aria-label={`Remover pendência ${p.descricao}`} onClick={() => setDeleting(p.id)}>
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </SectionCard>
  )
}
