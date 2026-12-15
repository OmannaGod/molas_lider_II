import { zodResolver } from '@hookform/resolvers/zod'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { type DefaultValues, type FieldValues, useForm } from 'react-hook-form'
import type { z } from 'zod'
import { Form } from '@/components/form'

type FormSchema = z.ZodType<FieldValues, FieldValues>

interface RenderFormOptions<S extends FormSchema> {
  schema: S
  defaultValues?: DefaultValues<z.input<S>>
  children: ReactNode
}

/** Renderiza campos dentro de um <Form> validado por zod, com botão "Enviar". */
export function renderForm<S extends FormSchema>({ schema, defaultValues, children }: RenderFormOptions<S>) {
  const onSubmit = vi.fn<(values: any) => void>()
  function Harness() {
    const form = useForm<z.input<S>, unknown, z.output<S>>({ resolver: zodResolver(schema), defaultValues })
    return (
      <Form form={form} onSubmit={onSubmit}>
        {children}
        <button type="submit">Enviar</button>
      </Form>
    )
  }
  const user = userEvent.setup()
  const utils = render(<Harness />)
  const submit = () => user.click(utils.getByRole('button', { name: 'Enviar' }))
  return { ...utils, user, onSubmit, submit }
}
