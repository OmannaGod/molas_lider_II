import { Loader2 } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import type { FieldValues } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import type { BaseFieldProps } from './types'

type NativeInputProps = Pick<
  ComponentProps<'input'>,
  'type' | 'placeholder' | 'autoComplete' | 'inputMode' | 'maxLength' | 'autoFocus'
>

export interface TextInputProps<T extends FieldValues> extends BaseFieldProps<T>, NativeInputProps {
  leftIcon?: ReactNode
  rightIcon?: ReactNode
  loading?: boolean
  /** Elemento interativo à direita (ex.: botão de mostrar senha). Substitui rightIcon. */
  rightSlot?: ReactNode
  /** Máscara aplicada a cada digitação (ex.: formatCnpj). */
  format?: (value: string) => string
  /** Chamado a cada digitação, com o valor já formatado. */
  onValueChange?: (value: string) => void
}

/** Campo de texto de uma linha, com ícones opcionais e estado de carregando. */
export function TextInput<T extends FieldValues>({
  leftIcon,
  rightIcon,
  rightSlot,
  loading,
  type = 'text',
  placeholder,
  autoComplete,
  inputMode,
  maxLength,
  autoFocus,
  format,
  onValueChange,
  ...fieldProps
}: TextInputProps<T>) {
  const right = loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : (rightSlot ?? rightIcon)
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => (
        <div className="relative">
          {leftIcon && (
            <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center [&_svg]:size-4">
              {leftIcon}
            </span>
          )}
          <Input
            {...field}
            {...control}
            value={field.value ?? ''}
            onChange={(e) => {
              const v = format ? format(e.target.value) : e.target.value
              field.onChange(v)
              onValueChange?.(v)
            }}
            type={type}
            placeholder={placeholder}
            autoComplete={autoComplete}
            inputMode={inputMode}
            maxLength={maxLength}
            autoFocus={autoFocus}
            aria-busy={loading || undefined}
            className={cn(leftIcon && 'pl-9', right && 'pr-10')}
          />
          {right && (
            <span
              className={cn(
                'text-muted-foreground absolute inset-y-0 right-3 flex items-center [&_svg]:size-4',
                !rightSlot && 'pointer-events-none',
              )}
            >
              {right}
            </span>
          )}
        </div>
      )}
    />
  )
}
