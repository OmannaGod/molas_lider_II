import { ChevronsUpDown, X } from 'lucide-react'
import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import { OptionList } from './option-list'
import { triggerClassName } from './styles'
import type { BaseFieldProps, Option } from './types'

export interface SelectProps<T extends FieldValues> extends BaseFieldProps<T> {
  options: Option[]
  placeholder?: string
  searchable?: boolean
  clearable?: boolean
  emptyText?: string
  /** Chamado quando o usuário escolhe ou limpa (depois de atualizar o campo). */
  onValueChange?: (value: string) => void
}

/** Seleção única com busca e limpar opcionais. Valor: string ('' quando vazio). */
export function Select<T extends FieldValues>({
  options,
  placeholder = 'Selecione...',
  searchable,
  clearable,
  emptyText,
  onValueChange,
  ...fieldProps
}: SelectProps<T>) {
  const [open, setOpen] = useState(false)
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => {
        const selected = options.find((o) => o.value === field.value)
        const showClear = clearable && !!selected && !control.disabled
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
                  <span className={cn('flex-1 truncate', !selected && 'text-muted-foreground')}>
                    {selected?.label ?? placeholder}
                  </span>
                  <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <OptionList
                  options={options}
                  searchable={searchable}
                  emptyText={emptyText}
                  isSelected={(v) => v === field.value}
                  onSelect={(v) => {
                    field.onChange(v)
                    onValueChange?.(v)
                    setOpen(false)
                  }}
                />
              </PopoverContent>
            </Popover>
            {showClear && (
              <button
                type="button"
                aria-label="Limpar seleção"
                onClick={() => {
                  field.onChange('')
                  onValueChange?.('')
                }}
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
