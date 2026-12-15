import { ptBR } from 'date-fns/locale'
import { CalendarDays } from 'lucide-react'
import { useState } from 'react'
import type { ControllerRenderProps, FieldValues, Path } from 'react-hook-form'
import { Calendar } from '@/components/ui/calendar'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatDateBR, maskDateBR, parseDateBR } from '@/lib/date'
import { type FieldControlProps, FormField } from './form-field'
import type { BaseFieldProps } from './types'

export interface DateInputProps<T extends FieldValues> extends BaseFieldProps<T> {
  /** Limita o calendário. Para validar a digitação use `zDate({ min, max })`. */
  min?: Date
  max?: Date
  placeholder?: string
}

/**
 * Data pt-BR (dd/MM/yyyy) por digitação com máscara ou calendário.
 * Valor: Date | null (vazio = null; digitação inválida = Invalid Date, rejeitada por `zDate`).
 */
export function DateInput<T extends FieldValues>({ min, max, placeholder = 'dd/mm/aaaa', ...fieldProps }: DateInputProps<T>) {
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => (
        <DateField field={field} control={control} min={min} max={max} placeholder={placeholder} />
      )}
    />
  )
}

interface DateFieldProps<T extends FieldValues> {
  field: ControllerRenderProps<T, Path<T>>
  control: FieldControlProps
  min?: Date
  max?: Date
  placeholder: string
}

const isValidDate = (v: unknown): v is Date => v instanceof Date && !Number.isNaN(v.getTime())

function DateField<T extends FieldValues>({ field, control, min, max, placeholder }: DateFieldProps<T>) {
  const value: unknown = field.value
  const [text, setText] = useState(() => (isValidDate(value) ? formatDateBR(value) : ''))
  const [open, setOpen] = useState(false)
  const [prevValue, setPrevValue] = useState(value)

  // Sincroniza com mudanças externas (reset do form, calendário).
  if (value !== prevValue) {
    setPrevValue(value)
    if (isValidDate(value) && formatDateBR(value) !== text) setText(formatDateBR(value))
    if (value == null && text !== '') setText('')
  }

  const handleText = (raw: string) => {
    const masked = maskDateBR(raw)
    setText(masked)
    if (!masked) return field.onChange(null)
    field.onChange(parseDateBR(masked) ?? new Date(Number.NaN))
  }

  const disabledDays = [...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])]

  return (
    <div className="relative">
      <Input
        {...control}
        ref={field.ref}
        name={field.name}
        onBlur={field.onBlur}
        value={text}
        onChange={(e) => handleText(e.target.value)}
        placeholder={placeholder}
        inputMode="numeric"
        autoComplete="off"
        className="pr-10"
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label="Abrir calendário"
            disabled={control.disabled}
            className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-3 flex items-center disabled:opacity-50"
          >
            <CalendarDays className="size-4" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="end">
          <Calendar
            mode="single"
            locale={ptBR}
            selected={isValidDate(value) ? value : undefined}
            defaultMonth={isValidDate(value) ? value : undefined}
            startMonth={min}
            endMonth={max}
            disabled={disabledDays}
            onSelect={(d) => {
              field.onChange(d ?? null)
              setText(d ? formatDateBR(d) : '')
              setOpen(false)
            }}
            autoFocus
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
