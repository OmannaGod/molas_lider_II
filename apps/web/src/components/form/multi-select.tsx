import { ChevronsUpDown, X } from 'lucide-react'
import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'
import { Badge } from '@/components/ui/badge'
import { CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import { OptionList } from './option-list'
import { triggerClassName } from './styles'
import type { BaseFieldProps, Option } from './types'

export interface MultiSelectProps<T extends FieldValues> extends BaseFieldProps<T> {
  options: Option[]
  placeholder?: string
  searchable?: boolean
  /** Mostra "Selecionar todos"/"Limpar todos" no topo da lista. */
  selectAll?: boolean
  /** Quantidade máxima de itens selecionados. */
  max?: number
  emptyText?: string
}

/** Seleção múltipla com chips removíveis, busca, selecionar todos e limite. Valor: string[]. */
export function MultiSelect<T extends FieldValues>({
  options,
  placeholder = 'Selecione...',
  searchable = true,
  selectAll,
  max,
  emptyText,
  ...fieldProps
}: MultiSelectProps<T>) {
  const [open, setOpen] = useState(false)
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => {
        const value: string[] = field.value ?? []
        const limit = max ?? Infinity
        const reachedMax = value.length >= limit
        const selectable = options.filter((o) => !o.disabled)
        const allSelected = value.length >= Math.min(limit, selectable.length)
        const selectedOptions = value
          .map((v) => options.find((o) => o.value === v))
          .filter((o): o is Option => !!o)

        const toggle = (v: string) =>
          field.onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
        const toggleAll = () =>
          field.onChange(allSelected ? [] : selectable.slice(0, limit).map((o) => o.value))

        return (
          <div className="grid gap-2">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  role="combobox"
                  aria-expanded={open}
                  {...control}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  className={triggerClassName}
                >
                  <span className={cn('flex-1 truncate', !value.length && 'text-muted-foreground')}>
                    {value.length ? `${value.length} selecionado${value.length > 1 ? 's' : ''}` : placeholder}
                    {max !== undefined && value.length > 0 && ` (máx. ${max})`}
                  </span>
                  <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <OptionList
                  options={options}
                  searchable={searchable}
                  emptyText={emptyText}
                  isSelected={(v) => value.includes(v)}
                  isDisabled={(o) => reachedMax && !value.includes(o.value)}
                  onSelect={toggle}
                  header={
                    selectAll && (
                      <>
                        <CommandGroup>
                          <CommandItem value="__all__" keywords={[]} onSelect={toggleAll} className="font-medium">
                            {allSelected ? 'Limpar todos' : 'Selecionar todos'}
                          </CommandItem>
                        </CommandGroup>
                        <CommandSeparator />
                      </>
                    )
                  }
                />
              </PopoverContent>
            </Popover>
            {selectedOptions.length > 0 && (
              <ul className="flex flex-wrap gap-1.5" aria-label="Itens selecionados">
                {selectedOptions.map((o) => (
                  <li key={o.value}>
                    <Badge variant="secondary" className="gap-1 pr-1">
                      {o.label}
                      <button
                        type="button"
                        aria-label={`Remover ${o.label}`}
                        disabled={control.disabled}
                        onClick={() => toggle(o.value)}
                        className="hover:bg-foreground/10 rounded-sm p-0.5"
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      }}
    />
  )
}
