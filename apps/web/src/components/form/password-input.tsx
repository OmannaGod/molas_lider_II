import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'
import { TextInput, type TextInputProps } from './text-input'

type PasswordInputProps<T extends FieldValues> = Omit<TextInputProps<T>, 'type' | 'rightIcon' | 'rightSlot'>

/** Campo de senha com botão mostrar/ocultar. */
export function PasswordInput<T extends FieldValues>({
  autoComplete = 'current-password',
  ...props
}: PasswordInputProps<T>) {
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  return (
    <TextInput
      {...props}
      autoComplete={autoComplete}
      type={visible ? 'text' : 'password'}
      rightSlot={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          aria-pressed={visible}
          disabled={props.disabled}
          className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm outline-none focus-visible:ring-2 disabled:opacity-50"
        >
          <Icon />
        </button>
      }
    />
  )
}
