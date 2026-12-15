import { screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { DateInput, TimeInput, zDate } from '@/components/form'
import { renderForm } from '@/test/render-form'

describe('DateInput', () => {
  const schema = z.object({ dia: zDate({ max: new Date(2026, 11, 31) }) })

  it('aplica máscara e envia Date', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { dia: null },
      children: <DateInput name="dia" label="Dia" />,
    })
    const input = screen.getByLabelText('Dia')
    await user.type(input, '05032026')
    expect(input).toHaveValue('05/03/2026')
    await submit()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    const d: Date = onSubmit.mock.calls[0][0].dia
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 5])
  })

  it('data inexistente vira erro "Data inválida"', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { dia: null },
      children: <DateInput name="dia" label="Dia" />,
    })
    await user.type(screen.getByLabelText('Dia'), '31022026')
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Data inválida')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('data incompleta vira erro "Data inválida"', async () => {
    const { user, submit } = renderForm({
      schema,
      defaultValues: { dia: null },
      children: <DateInput name="dia" label="Dia" />,
    })
    await user.type(screen.getByLabelText('Dia'), '121')
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Data inválida')
  })

  it('fora do intervalo vira erro', async () => {
    const { user, submit } = renderForm({
      schema,
      defaultValues: { dia: null },
      children: <DateInput name="dia" label="Dia" />,
    })
    await user.type(screen.getByLabelText('Dia'), '01012027')
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Data fora do intervalo permitido')
  })

  it('vazio e obrigatório pede a data', async () => {
    const { submit } = renderForm({
      schema,
      defaultValues: { dia: null },
      children: <DateInput name="dia" label="Dia" />,
    })
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe a data')
  })

  it('mostra valor inicial e abre o calendário em pt-BR', async () => {
    const { user } = renderForm({
      schema,
      defaultValues: { dia: new Date(2026, 2, 5) },
      children: <DateInput name="dia" label="Dia" />,
    })
    expect(screen.getByLabelText('Dia')).toHaveValue('05/03/2026')
    await user.click(screen.getByRole('button', { name: 'Abrir calendário' }))
    expect(await screen.findByText(/março 2026/i)).toBeInTheDocument()
  })
})

describe('TimeInput', () => {
  it('envia HH:mm', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema: z.object({ hora: z.string().regex(/^\d{2}:\d{2}$/, 'Hora inválida') }),
      defaultValues: { hora: '' },
      children: <TimeInput name="hora" label="Hora" step={15} />,
    })
    const input = screen.getByLabelText('Hora')
    expect(input).toHaveAttribute('step', '900')
    await user.type(input, '14:30')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ hora: '14:30' }))
  })
})
