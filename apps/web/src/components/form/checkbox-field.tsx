import type { FieldValues } from 'react-hook-form'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField } from './form-field'
import type { BaseFieldProps } from './types'

export interface CheckboxFieldProps<T extends FieldValues> extends Omit<BaseFieldProps<T>, 'label'> {
  /** Texto ao lado da caixa. */
  label: string
}

/** Checkbox único (boolean), com o texto ao lado. */
export function CheckboxField<T extends FieldValues>({ label, ...fieldProps }: CheckboxFieldProps<T>) {
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => (
        <label htmlFor={control.id} className="flex items-center gap-2 text-sm font-medium">
          <Checkbox
            {...control}
            ref={field.ref}
            name={field.name}
            onBlur={field.onBlur}
            checked={!!field.value}
            onCheckedChange={(c) => field.onChange(c === true)}
          />
          {label}
        </label>
      )}
    />
  )
}
