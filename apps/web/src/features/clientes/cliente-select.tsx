import { formatDocumento } from '@/lib/masks'
import { useQuery } from '@tanstack/react-query'
import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'
import { FormField } from '@/components/form'
import { triggerClassName } from '@/components/form/styles'
import type { BaseFieldProps } from '@/components/form'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { cn } from '@/lib/utils'
import { clientesListQuery } from './clientes-api'

/** O mínimo do cliente para mostrar no combobox. */
export interface ClienteRef {
  id: string
  nome: string
  tipo?: 'FISICA' | 'JURIDICA'
  documento: string | null
}

export interface ClienteSelectProps<T extends FieldValues> extends BaseFieldProps<T> {
  /** Cliente já escolhido (para mostrar o nome sem buscar). */
  initial?: ClienteRef | null
  placeholder?: string
  /** Chamado ao escolher/limpar (ex.: carregar os veículos do cliente). */
  onPick?: (cliente: ClienteRef | null) => void
}

/** Combobox de cliente com busca no servidor (nome, documento ou placa). Valor: id ('' = nenhum). */
export function ClienteSelect<T extends FieldValues>({ initial, placeholder = 'Buscar cliente...', onPick, ...fieldProps }: ClienteSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [picked, setPicked] = useState<ClienteRef | null>(initial ?? null)
  const search = useDebouncedValue(text.trim(), 300)
  const list = useQuery({ ...clientesListQuery({ search: search || undefined, pageSize: 20, page: 1 }), enabled: open })

  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => {
        const value = (field.value as string) || ''
        const current = [picked, initial].find((s) => s && s.id === value)
        const label = value ? (current?.nome ?? '…') : null
        const showClear = !!value && !control.disabled
        const select = (s: ClienteRef | null) => {
          setPicked(s)
          field.onChange(s?.id ?? '')
          onPick?.(s)
          setOpen(false)
          setText('')
        }
        return (
          <div className="relative">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  role="combobox"
                  aria-expanded={open}
                  {...control}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  className={cn(triggerClassName, showClear && 'pr-14')}
                >
                  <span className={cn('flex-1 truncate', !label && 'text-muted-foreground')}>{label ?? placeholder}</span>
                  <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput placeholder="Buscar por nome, documento ou placa..." value={text} onValueChange={setText} />
                  <CommandList className="scrollbar-none">
                    {list.isFetching && !list.data ? (
                      <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Buscando...
                      </div>
                    ) : (
                      <CommandEmpty>{list.isError ? 'Não foi possível buscar.' : 'Nenhum cliente encontrado.'}</CommandEmpty>
                    )}
                    <CommandGroup>
                      {list.data?.data.map((s) => (
                        <CommandItem key={s.id} value={s.id} onSelect={() => select(s)} aria-selected={s.id === value}>
                          <Check className={cn('size-4 shrink-0', s.id === value ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                          <span className="grid min-w-0">
                            <span className="truncate">{s.nome}</span>
                            {s.documento && <span className="text-muted-foreground truncate text-xs tabular-nums">{formatDocumento(s.documento, s.tipo)}</span>}
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {showClear && (
              <button
                type="button"
                aria-label={`Limpar ${fieldProps.label ?? 'cliente'}`}
                onClick={() => select(null)}
                className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-8 flex items-center"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        )
      }}
    />
  )
}
