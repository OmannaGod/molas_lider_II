import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import { CircleAlert, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useIsMobile } from '@/hooks/use-mobile'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Metadados opcionais por coluna (classes do th/td). */
export interface ColumnMetaClass {
  className?: string
}

export interface DataTableProps<T> {
  columns: ColumnDef<T, never>[] | ColumnDef<T>[]
  data?: T[]
  isLoading?: boolean
  error?: unknown
  onRetry?: () => void
  emptyText?: string
  /** Linha menor abaixo do emptyText (ex.: "Clique em + Nova OS para cadastrar."). */
  emptyHint?: string
  getRowId?: (row: T) => string
  skeletonRows?: number
  className?: string
  /** No mobile (< md), cada linha vira um card com este conteúdo (no lugar da tabela). */
  renderCard?: (row: T) => React.ReactNode
}

/** Tabela com estados de carregando, vazio e erro. Sem barra de rolagem visível. */
export function DataTable<T>({
  columns,
  data,
  isLoading,
  error,
  onRetry,
  emptyText = 'Nenhum registro encontrado.',
  emptyHint,
  getRowId,
  skeletonRows = 5,
  className,
  renderCard,
}: DataTableProps<T>) {
  const isMobile = useIsMobile()
  // TanStack Table v8 não é compatível com o React Compiler; o componente apenas não é memoizado.
  // oxlint-disable-next-line react/incompatible-library
  const table = useReactTable({
    data: data ?? [],
    columns: columns as ColumnDef<T>[],
    getCoreRowModel: getCoreRowModel(),
    getRowId,
    manualPagination: true,
  })
  const colCount = table.getAllLeafColumns().length
  const metaClass = (meta: unknown) => (meta as ColumnMetaClass | undefined)?.className

  const message = (icon: React.ReactNode, children: React.ReactNode) => (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colCount} className="h-40 text-center">
        <div className="text-muted-foreground flex flex-col items-center justify-center gap-2">
          {icon}
          {children}
        </div>
      </TableCell>
    </TableRow>
  )

  if (isMobile && renderCard) {
    return (
      <CardList
        rows={table.getRowModel().rows.map((r) => ({ id: r.id, node: renderCard(r.original) }))}
        isLoading={isLoading}
        error={error}
        onRetry={onRetry}
        emptyText={emptyText}
        emptyHint={emptyHint}
        skeletonRows={skeletonRows}
        className={className}
      />
    )
  }

  return (
    <div className={cn('bg-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border shadow-xs', className)}>
      {/* O container da tabela rola (vertical e horizontal); o cabeçalho fica fixo no topo. */}
      <Table aria-busy={isLoading || undefined} containerClassName="min-h-0 flex-1 overflow-auto">
        <TableHeader className="bg-muted sticky top-0 z-10 shadow-[inset_0_-1px_0_var(--border)]">
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => (
                <TableHead
                  key={header.id}
                  className={cn('text-muted-foreground h-11 px-4 text-xs font-semibold tracking-wide uppercase', metaClass(header.column.columnDef.meta))}
                >
                  {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {isLoading
            ? Array.from({ length: skeletonRows }, (_, i) => (
                <TableRow key={i} data-testid="row-skeleton" className="hover:bg-transparent">
                  {Array.from({ length: colCount }, (__, j) => (
                    <TableCell key={j} className="px-4 py-3">
                      <Skeleton className="h-4 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : error
              ? message(
                  <CircleAlert className="text-destructive size-6" aria-hidden="true" />,
                  <>
                    <p className="text-foreground">{getErrorMessage(error)}</p>
                    {onRetry && (
                      <Button variant="outline" size="sm" onClick={onRetry}>
                        Tentar de novo
                      </Button>
                    )}
                  </>,
                )
              : table.getRowModel().rows.length === 0
                ? message(<Inbox className="size-6" aria-hidden="true" />, <><p>{emptyText}</p>{emptyHint && <p className="text-xs">{emptyHint}</p>}</>)
                : table.getRowModel().rows.map((row) => (
                    <TableRow key={row.id}>
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id} className={cn('px-4 py-3', metaClass(cell.column.columnDef.meta))}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
        </TableBody>
      </Table>
    </div>
  )
}

interface CardListProps {
  rows: { id: string; node: React.ReactNode }[]
  isLoading?: boolean
  error?: unknown
  onRetry?: () => void
  emptyText: string
  emptyHint?: string
  skeletonRows: number
  className?: string
}

/** Versão mobile da DataTable: lista de cards que rola por dentro, com os mesmos estados. */
function CardList({ rows, isLoading, error, onRetry, emptyText, emptyHint, skeletonRows, className }: CardListProps) {
  const box = (children: React.ReactNode) => (
    <div className="bg-card text-muted-foreground flex flex-col items-center justify-center gap-2 rounded-xl border p-8 text-center shadow-xs">
      {children}
    </div>
  )
  if (error && !isLoading) {
    return box(
      <>
        <CircleAlert className="text-destructive size-6" aria-hidden="true" />
        <p className="text-foreground">{getErrorMessage(error)}</p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar de novo
          </Button>
        )}
      </>,
    )
  }
  if (!isLoading && rows.length === 0) {
    return box(
      <>
        <Inbox className="size-6" aria-hidden="true" />
        <p>{emptyText}</p>
        {emptyHint && <p className="text-xs">{emptyHint}</p>}
      </>,
    )
  }
  return (
    <ul aria-label="Registros" aria-busy={isLoading || undefined} className={cn('scrollbar-none grid min-h-0 flex-1 content-start gap-2 overflow-y-auto', className)}>
      {isLoading
        ? Array.from({ length: skeletonRows }, (_, i) => (
            <li key={i} data-testid="card-skeleton" className="bg-card grid gap-2 rounded-xl border p-3 shadow-xs">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/3" />
            </li>
          ))
        : rows.map((r) => (
            <li key={r.id} className="bg-card min-w-0 rounded-xl border p-3 shadow-xs">
              {r.node}
            </li>
          ))}
    </ul>
  )
}
