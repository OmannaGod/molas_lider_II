import type { Pendencia } from '@molas/shared'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatIsoDateBR } from '@/lib/date'
import { cn } from '@/lib/utils'
import { Section } from './os-ui'

interface OsPendenciasSectionProps {
  pendencias: Pendencia[]
  canEdit: boolean
  onAdd: () => void
  onEdit: (p: Pendencia) => void
  onToggle: (p: Pendencia) => void
  onRemove: (p: Pendencia) => void
}

function StatusChip({ p, canEdit, onToggle, className }: { p: Pendencia; canEdit: boolean; onToggle: (p: Pendencia) => void; className?: string }) {
  const realizado = p.status === 'REALIZADO'
  const cls = cn('rounded-md border px-2 py-0.5 text-xs font-medium', realizado ? 'border-success/40 bg-success/10 text-success' : 'border-warning/40 bg-warning/10 text-warning', className)
  const label = realizado ? '✓ Realizado' : 'Pendente'
  if (!canEdit) return <span className={cls}>{label}</span>
  return (
    <button type="button" title="Clique para alternar o status" onClick={() => onToggle(p)} className={cn(cls, 'hover:opacity-80')}>
      {label}
    </button>
  )
}

/** Pendências (retornos) da OS: descrição, data de retorno, status alternável. */
export function OsPendenciasSection({ pendencias, canEdit, onAdd, onEdit, onToggle, onRemove }: OsPendenciasSectionProps) {
  const abertas = pendencias.filter((p) => p.status === 'PENDENTE').length
  const botoes = (p: Pendencia) => (
    <span className="inline-flex gap-1">
      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Editar pendência ${p.descricao}`} onClick={() => onEdit(p)}>
        <Pencil aria-hidden="true" />
      </Button>
      <Button type="button" size="icon" variant="ghost" className="text-destructive size-8" aria-label={`Remover pendência ${p.descricao}`} onClick={() => onRemove(p)}>
        <Trash2 aria-hidden="true" />
      </Button>
    </span>
  )
  return (
    <Section
      title="Pendências"
      badge={abertas > 0 && <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">{abertas} {abertas === 1 ? 'pendente' : 'pendentes'}</Badge>}
      actions={
        canEdit && (
          <Button type="button" size="sm" variant="outline" onClick={onAdd}>
            <Plus aria-hidden="true" /> Adicionar pendência
          </Button>
        )
      }
    >
      {pendencias.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-sm">Nenhuma pendência registrada.</p>
      ) : (
        <>
          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead className="w-32">Data retorno</TableHead>
                <TableHead className="w-32">Status</TableHead>
                {canEdit && <TableHead className="w-20"><span className="sr-only">Ações</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pendencias.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="whitespace-normal">{p.descricao}</TableCell>
                  <TableCell className="tabular-nums">{formatIsoDateBR(p.dataRetorno)}</TableCell>
                  <TableCell><StatusChip p={p} canEdit={canEdit} onToggle={onToggle} /></TableCell>
                  {canEdit && <TableCell className="text-right">{botoes(p)}</TableCell>}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ul className="grid gap-2 md:hidden" aria-label="Pendências">
            {pendencias.map((p) => (
              <li key={p.id} className="grid gap-2 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium tabular-nums">Retorno {formatIsoDateBR(p.dataRetorno)}</span>
                  {canEdit && botoes(p)}
                </div>
                <span className="text-sm">{p.descricao}</span>
                <StatusChip p={p} canEdit={canEdit} onToggle={onToggle} className="justify-self-start" />
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  )
}
