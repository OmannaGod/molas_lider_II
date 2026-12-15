import type { FieldValues } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { decimalToDigits, digitsToDecimal, maskBRL } from '@/lib/money'
import { FormField } from './form-field'
import type { BaseFieldProps } from './types'

export interface CurrencyInputProps<T extends FieldValues> extends BaseFieldProps<T> {
  placeholder?: string
}

/**
 * Valor em reais com máscara (1.234,56). Valor do campo: string decimal "1234.56" ('' quando vazio).
 * Os dígitos digitados entram como centavos; colar "1.234,56" também funciona.
 */
export function CurrencyInput<T extends FieldValues>({ placeholder = '0,00', ...fieldProps }: CurrencyInputProps<T>) {
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => (
        <div className="relative">
          <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm" aria-hidden="true">
            R$
          </span>
          <Input
            {...control}
            ref={field.ref}
            name={field.name}
            onBlur={field.onBlur}
            value={maskBRL(decimalToDigits(field.value ?? ''))}
            onChange={(e) => field.onChange(digitsToDecimal(e.target.value))}
            inputMode="numeric"
            autoComplete="off"
            placeholder={placeholder}
            className="pl-10 text-right tabular-nums"
          />
        </div>
      )}
    />
  )
}
