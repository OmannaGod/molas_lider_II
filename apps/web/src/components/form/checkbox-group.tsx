import type { FieldValues } from 'react-hook-form'
import { Checkbox } from '@/components/ui/checkbox'
import { FormField } from './form-field'
import type { BaseFieldProps, Option } from './types'

export interface CheckboxGroupSection {
  label: string
  options: Option[]
}

export interface CheckboxGroupProps<T extends FieldValues> extends BaseFieldProps<T> {
  groups: CheckboxGroupSection[]
}

/** Checkboxes agrupados por seção (ex.: permissões por módulo), com "marcar todas". Valor: string[]. */
export function CheckboxGroup<T extends FieldValues>({ groups, ...fieldProps }: CheckboxGroupProps<T>) {
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => {
        const value: string[] = field.value ?? []
        const disabled = control.disabled
        const set = (next: string[]) => field.onChange(next)
        const toggle = (v: string, checked: boolean) =>
          set(checked ? [...value, v] : value.filter((x) => x !== v))

        return (
          <div
            id={control.id}
            role="group"
            aria-describedby={control['aria-describedby']}
            aria-invalid={control['aria-invalid']}
            className="grid gap-3"
          >
            {groups.map((group) => {
              const keys = group.options.filter((o) => !o.disabled).map((o) => o.value)
              const selected = keys.filter((k) => value.includes(k)).length
              const all = keys.length > 0 && selected === keys.length
              const headId = `${control.id}-${group.label}`
              return (
                <fieldset key={group.label} className="bg-muted/30 rounded-lg border p-3" aria-labelledby={headId}>
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <Checkbox
                      checked={all ? true : selected > 0 ? 'indeterminate' : false}
                      disabled={disabled}
                      aria-label={`Todas de ${group.label}`}
                      onCheckedChange={(c) =>
                        set(c === true ? [...new Set([...value, ...keys])] : value.filter((v) => !keys.includes(v)))
                      }
                    />
                    <span id={headId}>{group.label}</span>
                    <span className="text-muted-foreground ml-auto text-xs font-normal">
                      {selected}/{keys.length}
                    </span>
                  </label>
                  <div className="mt-2 grid gap-2 pl-6 sm:grid-cols-2">
                    {group.options.map((o) => (
                      <label key={o.value} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={value.includes(o.value)}
                          disabled={disabled || o.disabled}
                          onCheckedChange={(c) => toggle(o.value, c === true)}
                          aria-label={o.label}
                        />
                        <span>{o.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )
            })}
          </div>
        )
      }}
    />
  )
}
