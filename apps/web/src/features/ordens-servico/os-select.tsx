import { useQuery } from '@tanstack/react-query'
import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'
import { type BaseFieldProps, FormField } from '@/components/form'
import { triggerClassName } from '@/components/form/styles'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatIsoDateBR } from '@/lib/date'
import { formatPlaca } from '@/lib/masks'
import { cn } from '@/lib/utils'
import { osLookupQuery } from '@/features/lookup/lookup-api'
import { useDebouncedValue } from '@/hooks/use-debounced-value'

export interface OsSelectProps<T extends FieldValues> extends BaseFieldProps<T> {
  /** Só as OS (e orçamentos) deste cliente. */
  clienteId: string
  placeholder?: string
  /** OS já escolhida ao abrir, para mostrar o código sem buscar. */
  codigoInicial?: { numero: number; codigo: string }
}

/** Combobox de OS do cliente (busca por número ou placa). Valor: número em texto ('' = nenhuma). */
export function OsSelect<T extends FieldValues>({ clienteId, placeholder = 'Nenhuma', codigoInicial, ...fieldProps }: OsSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  // Código "AAAA-NNNN" da OS escolhida (o valor do campo é o número).
  const [codigos, setCodigos] = useState<Record<string, string>>(() => (codigoInicial ? { [String(codigoInicial.numero)]: codigoInicial.codigo } : {}))
  // Busca no servidor (número contém ou placa), sem limite de período.
  const q = useDebouncedValue(text.trim().toUpperCase(), 300)
  const list = useQuery({ ...osLookupQuery(clienteId, q), enabled: open })
  const loading = list.isFetching && !list.data
  const options = list.data ?? []

  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => {
        const value = (field.value as string) || ''
        const showClear = !!value && !control.disabled
        const select = (o: { numero: number; codigo: string } | null) => {
          if (o) setCodigos((c) => ({ ...c, [String(o.numero)]: o.codigo }))
          field.onChange(o ? String(o.numero) : '')
          setOpen(false)
          setText('')
        }
        return (
          <div className="relative">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button type="button" role="combobox" aria-expanded={open} {...control} ref={field.ref} onBlur={field.onBlur} className={cn(triggerClassName, showClear && 'pr-14')}>
                  <span className={cn('flex-1 truncate', !value && 'text-muted-foreground')}>{value ? `OS #${codigos[value] ?? options.find((o) => String(o.numero) === value)?.codigo ?? value}` : placeholder}</span>
                  <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput placeholder="Nº da OS (ex.: 2026-0005) ou placa..." value={text} onValueChange={setText} />
                  <CommandList className="scrollbar-none">
                    {loading ? (
                      <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
                        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Buscando...
                      </div>
                    ) : (
                      <CommandEmpty>{list.isError ? 'Não foi possível buscar.' : q ? 'Nenhuma OS encontrada.' : 'Nenhuma OS deste cliente.'}</CommandEmpty>
                    )}
                    <CommandGroup>
                      {options.map((o) => (
                        <CommandItem key={o.numero} value={String(o.numero)} onSelect={() => select(o)} aria-selected={String(o.numero) === value}>
                          <Check className={cn('size-4 shrink-0', String(o.numero) === value ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                          <span className="grid min-w-0">
                            <span className="truncate">
                              {o.tipo === 'ORCAMENTO' ? 'Orçamento' : 'OS'} #{o.codigo}
                            </span>
                            <span className="text-muted-foreground truncate text-xs tabular-nums">
                              {[formatIsoDateBR(o.data), o.placa && formatPlaca(o.placa), o.modelo].filter(Boolean).join(' · ')}
                            </span>
                          </span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {showClear && (
              <button type="button" aria-label="Limpar OS" onClick={() => select(null)} className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-8 flex items-center">
                <X className="size-4" />
              </button>
            )}
          </div>
        )
      }}
    />
  )
}
