import { type ReactNode, useId } from 'react'
import {
  Controller,
  type ControllerFieldState,
  type ControllerRenderProps,
  type FieldValues,
  type Path,
  useFormContext,
} from 'react-hook-form'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { BaseFieldProps } from './types'

/** Atributos de acessibilidade que o controle do campo deve receber. */
export interface FieldControlProps {
  id: string
  'aria-describedby'?: string
  'aria-invalid': boolean
  required?: boolean
  disabled?: boolean
}

export interface FieldRenderArgs<T extends FieldValues> {
  field: ControllerRenderProps<T, Path<T>>
  fieldState: ControllerFieldState
  control: FieldControlProps
}

interface FormFieldProps<T extends FieldValues> extends BaseFieldProps<T> {
  render: (args: FieldRenderArgs<T>) => ReactNode
  /** Conteúdo extra à direita da label (ex.: contador de caracteres). */
  labelAside?: ReactNode
}

/** Wrapper padrão: label, obrigatório, descrição, erro e ids acessíveis. */
export function FormField<T extends FieldValues>({
  name,
  label,
  hideLabel,
  description,
  required,
  disabled,
  className,
  labelAside,
  render,
}: FormFieldProps<T>) {
  const { control } = useFormContext<T>()
  const id = useId()
  const descriptionId = `${id}-description`
  const messageId = `${id}-message`

  return (
    <Controller
      control={control}
      name={name}
      disabled={disabled}
      render={({ field, fieldState }) => {
        const error = fieldState.error?.message
        const describedBy = [description && descriptionId, error && messageId].filter(Boolean).join(' ') || undefined
        return (
          <div className={cn('grid content-start gap-2', className)} data-invalid={!!error || undefined}>
            {(label || labelAside) && (
              <div className={cn('flex items-center justify-between gap-2', hideLabel && !labelAside && 'sr-only')}>
                {label && (
                  <Label htmlFor={id} className={cn(error && 'text-destructive', hideLabel && 'sr-only')}>
                    {label}
                    {required && (
                      <span className="text-destructive" aria-hidden="true">
                        *
                      </span>
                    )}
                  </Label>
                )}
                {labelAside}
              </div>
            )}
            {render({
              field,
              fieldState,
              control: {
                id,
                'aria-describedby': describedBy,
                'aria-invalid': !!error,
                required,
                disabled: disabled ?? field.disabled,
              },
            })}
            {description && (
              <p id={descriptionId} className="text-muted-foreground text-sm">
                {description}
              </p>
            )}
            {error && (
              <p id={messageId} role="alert" className="text-destructive text-sm font-medium">
                {error}
              </p>
            )}
          </div>
        )
      }}
    />
  )
}
