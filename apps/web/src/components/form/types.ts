import type { FieldValues, Path } from 'react-hook-form'

/** Props comuns a todos os campos da biblioteca de formulário. */
export interface BaseFieldProps<T extends FieldValues> {
  name: Path<T>
  label?: string
  /** Rótulo só para leitor de tela (ex.: campo dentro de tabela). */
  hideLabel?: boolean
  description?: string
  required?: boolean
  disabled?: boolean
  className?: string
}

export interface Option {
  value: string
  label: string
  disabled?: boolean
}
