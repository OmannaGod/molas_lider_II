import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from '@/components/ui/pagination'
import { useIsMobile } from '@/hooks/use-mobile'
import { pageRange, rangeLabel, totalPages } from '@/lib/pagination'
import { cn } from '@/lib/utils'

interface DataPaginationProps {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  className?: string
}

/** "Mostrando X–Y de Z" + anterior/próxima + números com reticências. No mobile: anterior / "Página X de Y" / próxima. */
export function DataPagination({ page, pageSize, total, onPageChange, className }: DataPaginationProps) {
  const pages = totalPages(total, pageSize)
  const isMobile = useIsMobile()
  if (isMobile) {
    return (
      <div className={cn('grid gap-1', className)}>
        {pages > 1 && (
          <nav aria-label="Paginação" className="flex items-center justify-between gap-2">
            <Button variant="outline" size="sm" className="h-10" aria-label="Página anterior" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
              <ChevronLeft />
              Anterior
            </Button>
            <span className="text-sm font-medium tabular-nums" aria-current="page">
              Página {page} de {pages}
            </span>
            <Button variant="outline" size="sm" className="h-10" aria-label="Próxima página" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
              Próxima
              <ChevronRight />
            </Button>
          </nav>
        )}
        <p className="text-muted-foreground text-center text-xs" aria-live="polite">
          {rangeLabel(page, pageSize, total)}
        </p>
      </div>
    )
  }
  return (
    <div className={cn('flex flex-col items-center justify-between gap-3 sm:flex-row', className)}>
      <p className="text-muted-foreground text-sm" aria-live="polite">
        {rangeLabel(page, pageSize, total)}
      </p>
      {pages > 1 && (
        <Pagination aria-label="Paginação" className="mx-0 w-auto">
          <PaginationContent>
            <PaginationItem>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Página anterior"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
              >
                <ChevronLeft />
              </Button>
            </PaginationItem>
            {pageRange(page, pages).map((item, i) => (
              <PaginationItem key={item === 'ellipsis' ? `e${i}` : item}>
                {item === 'ellipsis' ? (
                  <PaginationEllipsis />
                ) : (
                  <Button
                    variant={item === page ? 'outline' : 'ghost'}
                    size="icon"
                    aria-label={`Página ${item}`}
                    aria-current={item === page ? 'page' : undefined}
                    onClick={() => item !== page && onPageChange(item)}
                    className={cn(item === page && 'border-primary text-primary font-semibold')}
                  >
                    {item}
                  </Button>
                )}
              </PaginationItem>
            ))}
            <PaginationItem>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Próxima página"
                disabled={page >= pages}
                onClick={() => onPageChange(page + 1)}
              >
                <ChevronRight />
              </Button>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
    </div>
  )
}
