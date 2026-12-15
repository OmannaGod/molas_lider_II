import type { OsServico } from '@molas/shared'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { brl, formatQtd } from './os-format'
import { Section } from './os-ui'

type Item = Omit<OsServico, 'solda'> & { solda?: boolean }

interface OsItemsSectionProps {
  kind: 'servico' | 'material'
  items: Item[]
  subtotal: number
  canEdit: boolean
  onAdd: () => void
  onEdit: (item: Item) => void
  onRemove: (item: Item) => void
}

/** Serviços (com solda) ou materiais da OS: tabela no desktop, cards no mobile, subtotal. */
export function OsItemsSection({ kind, items, subtotal, canEdit, onAdd, onEdit, onRemove }: OsItemsSectionProps) {
  const servico = kind === 'servico'
  const title = servico ? 'Serviços' : 'Materiais'
  const nome = servico ? 'serviço' : 'material'
  return (
    <Section
      title={title}
      actions={
        canEdit && (
          <Button type="button" size="sm" variant="outline" onClick={onAdd}>
            <Plus aria-hidden="true" /> Adicionar {nome}
          </Button>
        )
      }
    >
      {items.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-sm">Nenhum {nome} adicionado.</p>
      ) : (
        <>
          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Qtd</TableHead>
                <TableHead>Descrição</TableHead>
                {servico && <TableHead className="w-20">Solda</TableHead>}
                <TableHead className="text-right">Valor unit.</TableHead>
                <TableHead className="text-right">Valor total</TableHead>
                {canEdit && <TableHead className="w-20"><span className="sr-only">Ações</span></TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((i) => (
                <TableRow key={i.id}>
                  <TableCell className="tabular-nums">{formatQtd(i.quantidade)}</TableCell>
                  <TableCell className="whitespace-normal uppercase">{i.descricao}</TableCell>
                  {servico && <TableCell>{i.solda ? <SoldaBadge /> : <span className="text-muted-foreground">—</span>}</TableCell>}
                  <TableCell className="text-right tabular-nums">{brl(i.valorUnitario)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{brl(i.valorTotal)}</TableCell>
                  {canEdit && (
                    <TableCell className="text-right">
                      <ItemButtons nome={nome} item={i} onEdit={onEdit} onRemove={onRemove} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell colSpan={servico ? 4 : 3} className="text-xs font-semibold uppercase">Subtotal</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{brl(subtotal)}</TableCell>
                {canEdit && <TableCell />}
              </TableRow>
            </TableFooter>
          </Table>

          <ul className="grid gap-2 md:hidden" aria-label={title}>
            {items.map((i) => (
              <li key={i.id} className="grid gap-1 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">Qtd {formatQtd(i.quantidade)}</span>
                  <span className="flex items-center gap-2">
                    {i.solda && <SoldaBadge />}
                    <span className="font-semibold tabular-nums">{brl(i.valorTotal)}</span>
                  </span>
                </div>
                <span className="text-sm uppercase">{i.descricao}</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-xs tabular-nums">Unit. {brl(i.valorUnitario)}</span>
                  {canEdit && <ItemButtons nome={nome} item={i} onEdit={onEdit} onRemove={onRemove} />}
                </div>
              </li>
            ))}
            <li className="flex justify-between px-1 pt-1 text-sm font-semibold">
              <span>Subtotal</span>
              <span className="tabular-nums">{brl(subtotal)}</span>
            </li>
          </ul>
        </>
      )}
    </Section>
  )
}

function SoldaBadge() {
  return (
    <Badge variant="outline" className="border-orange-300 bg-orange-50 text-orange-700">
      Solda
    </Badge>
  )
}

function ItemButtons({ nome, item, onEdit, onRemove }: { nome: string; item: Item; onEdit: (i: Item) => void; onRemove: (i: Item) => void }) {
  return (
    <span className="inline-flex gap-1">
      <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={`Editar ${nome} ${item.descricao}`} onClick={() => onEdit(item)}>
        <Pencil aria-hidden="true" />
      </Button>
      <Button type="button" size="icon" variant="ghost" className="text-destructive size-8" aria-label={`Remover ${nome} ${item.descricao}`} onClick={() => onRemove(item)}>
        <Trash2 aria-hidden="true" />
      </Button>
    </span>
  )
}
