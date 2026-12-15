import { Clock } from 'lucide-react'
import type { FieldValues } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { FormField } from './form-field'
import type { BaseFieldProps } from './types'

export interface TimeInputProps<T extends FieldValues> extends BaseFieldProps<T> {
  /** Passo em minutos (padrão 1). */
  step?: number
  /** "HH:mm" */
  min?: string
  max?: string
}

/** Hora HH:mm (24h). Valor: string "HH:mm" ('' quando vazio). */
export function TimeInput<T extends FieldValues>({ step = 1, min, max, ...fieldProps }: TimeInputProps<T>) {
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => (
        <div className="relative">
          <Input
            {...field}
            {...control}
            value={field.value ?? ''}
            type="time"
            step={step * 60}
            min={min}
            max={max}
            className="pr-10 [&::-webkit-calendar-picker-indicator]:opacity-0"
          />
          <Clock
            className="text-muted-foreground pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>
      )}
    />
  )
}
