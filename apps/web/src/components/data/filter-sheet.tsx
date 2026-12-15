import { Funnel, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { type DefaultValues, type FieldValues, type Resolver, useForm } from 'react-hook-form'
import { Form } from '@/components/form'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { COMPACT_ACTION, COMPACT_LABEL } from './page-header'

interface FilterSheetProps<T extends FieldValues> {
  /** Filtros aplicados (da URL), no formato do formulário. Viram o rascunho ao abrir. */
  values: T
  /** Valores "sem filtro", aplicados pelo Limpar. */
  emptyValues: T
  /** Quantos filtros estão aplicados (badge do botão). */
  activeCount: number
  onApply: (values: T) => void
  resolver?: Resolver<T>
  title?: string
  /** Botão com rótulo (ex.: "Filtrar") no lugar do ícone. */
  triggerLabel?: string
  /** Campos do formulário (componentes de @/components/form). */
  children: ReactNode
}

/**
 * Ícone de filtro (com tooltip e badge) + painel lateral (direita). Os campos são rascunho:
 * só "Filtrar" aplica; fechar descarta; "Limpar" aplica os valores vazios.
 */
export function FilterSheet<T extends FieldValues>({
  values,
  emptyValues,
  activeCount,
  onApply,
  resolver,
  title = 'Filtros',
  triggerLabel,
  children,
}: FilterSheetProps<T>) {
  const [open, setOpen] = useState(false)
  const form = useForm<T>({ defaultValues: values as DefaultValues<T>, resolver })

  const onOpenChange = (next: boolean) => {
    if (next) form.reset(values)
    setOpen(next)
  }
  const apply = (v: T) => {
    onApply(v)
    setOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SheetTrigger asChild>
            <Button type="button" variant="outline" size={triggerLabel ? 'default' : 'icon'} aria-label={triggerLabel ? undefined : 'Filtros'} className={cn('relative shrink-0', triggerLabel && COMPACT_ACTION)}>
              <Funnel aria-hidden="true" />
              {triggerLabel && <span className={COMPACT_LABEL}>{triggerLabel}</span>}
              {activeCount > 0 && (
                <span className="bg-primary text-primary-foreground absolute -top-1.5 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] leading-none font-semibold tabular-nums">
                  {activeCount}
                </span>
              )}
            </Button>
          </SheetTrigger>
        </TooltipTrigger>
        <TooltipContent className={cn(triggerLabel && 'xl:hidden')}>{triggerLabel ?? 'Filtros'}</TooltipContent>
      </Tooltip>
      <SheetContent
        side="right"
        className="inset-y-2 right-2 h-auto w-[calc(100%-1rem)] gap-0 overflow-hidden rounded-xl border shadow-lg sm:max-w-md"
      >
        <SheetHeader className="border-b">
          <SheetTitle className="text-neutral-800 text-lg">{title}</SheetTitle>
          <SheetDescription className="sr-only">Escolha os filtros e clique em Filtrar.</SheetDescription>
        </SheetHeader>
        <Form form={form} onSubmit={apply} className="flex min-h-0 flex-1 flex-col gap-0">
          <div className="scrollbar-none grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-4">{children}</div>
          <SheetFooter className="flex-row justify-end border-t">
            <Button type="button" variant="outline" onClick={() => apply(emptyValues)}>
              Limpar
            </Button>
            <Button type="submit">Filtrar</Button>
          </SheetFooter>
        </Form>
      </SheetContent>
    </Sheet>
  )
}

export interface FilterChip {
  key: string
  label: string
  onRemove: () => void
}

/** Filtros ativos como chips; o X remove um filtro só. */
export function FilterChips({ chips }: { chips: FilterChip[] }) {
  if (chips.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Filtros ativos">
      {chips.map((chip) => (
        <li key={chip.key}>
          <Badge variant="secondary" className="gap-1 rounded-full py-1 pr-1 pl-3 text-sm font-normal">
            {chip.label}
            <button
              type="button"
              onClick={chip.onRemove}
              aria-label={`Remover filtro ${chip.label}`}
              className="hover:bg-foreground/10 rounded-full p-0.5"
            >
              <X className="size-3.5" />
            </button>
          </Badge>
        </li>
      ))}
    </ul>
  )
}
