import { type ComponentProps, useLayoutEffect, useRef } from 'react'
import { type FieldValues, useWatch } from 'react-hook-form'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import type { BaseFieldProps } from './types'

export interface TextAreaProps<T extends FieldValues> extends BaseFieldProps<T> {
  placeholder?: string
  rows?: number
  maxLength?: number
  /** Mostra "n/max" (ou "n" sem maxLength) ao lado da label. */
  showCount?: boolean
  /** Cresce conforme o conteúdo (padrão: true). */
  autoResize?: boolean
}

function resize(el: HTMLTextAreaElement | null) {
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

/** Área de texto com contador opcional e auto-resize. */
export function TextArea<T extends FieldValues>({
  placeholder,
  rows = 3,
  maxLength,
  showCount,
  autoResize = true,
  ...fieldProps
}: TextAreaProps<T>) {
  return (
    <FormField
      {...fieldProps}
      labelAside={showCount ? <CharCount name={fieldProps.name} max={maxLength} /> : undefined}
      render={({ field, control }) => (
        <AutoTextarea
          {...field}
          {...control}
          value={field.value ?? ''}
          placeholder={placeholder}
          rows={rows}
          maxLength={maxLength}
          autoResize={autoResize}
        />
      )}
    />
  )
}

type AutoTextareaProps = ComponentProps<typeof Textarea> & { autoResize: boolean; value: string }

function AutoTextarea({ autoResize, className, ref: fieldRef, ...props }: AutoTextareaProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  useLayoutEffect(() => {
    if (autoResize) resize(ref.current)
  }, [autoResize, props.value])

  return (
    <Textarea
      {...props}
      ref={(el) => {
        ref.current = el
        if (typeof fieldRef === 'function') fieldRef(el)
        else if (fieldRef) fieldRef.current = el
      }}
      className={cn(autoResize ? 'resize-none overflow-hidden [field-sizing:fixed]' : 'resize-y', className)}
    />
  )
}

function CharCount({ name, max }: { name: string; max?: number }) {
  const value = (useWatch({ name }) as string | undefined) ?? ''
  return (
    <span className="text-muted-foreground text-xs tabular-nums" aria-live="polite">
      {max ? `${value.length}/${max}` : value.length}
    </span>
  )
}
