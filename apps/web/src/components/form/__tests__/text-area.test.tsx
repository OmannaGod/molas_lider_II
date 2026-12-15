import { screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { TextArea } from '@/components/form'
import { renderForm } from '@/test/render-form'

const schema = z.object({ obs: z.string().max(10) })

describe('TextArea', () => {
  it('envia o texto digitado', async () => {
    const { user, submit, onSubmit } = renderForm({ schema, children: <TextArea name="obs" label="Observação" /> })
    await user.type(screen.getByLabelText('Observação'), 'oi')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ obs: 'oi' }))
  })

  it('mostra contador e não passa do máximo', async () => {
    const { user } = renderForm({
      schema,
      children: <TextArea name="obs" label="Observação" maxLength={10} showCount />,
    })
    expect(screen.getByText('0/10')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Observação'), 'abcdefghijklmn')
    expect(screen.getByLabelText('Observação')).toHaveValue('abcdefghij')
    expect(screen.getByText('10/10')).toBeInTheDocument()
  })
})
