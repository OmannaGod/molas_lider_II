import { screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { MultiSelect, type Option, Select } from '@/components/form'
import { renderForm } from '@/test/render-form'

const options: Option[] = [
  { value: 'tilapia', label: 'Tilápia' },
  { value: 'salmao', label: 'Salmão' },
  { value: 'camarao', label: 'Camarão' },
]

describe('Select', () => {
  const schema = z.object({ peixe: z.string({ error: 'Escolha um peixe' }).min(1, 'Escolha um peixe') })

  it('abre, escolhe uma opção e envia o valor', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      children: <Select name="peixe" label="Peixe" options={options} placeholder="Selecione" />,
    })
    const trigger = screen.getByLabelText('Peixe')
    expect(trigger).toHaveTextContent('Selecione')
    await user.click(trigger)
    await user.click(await screen.findByRole('option', { name: 'Salmão' }))
    expect(trigger).toHaveTextContent('Salmão')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ peixe: 'salmao' }))
  })

  it('filtra pela busca', async () => {
    const { user } = renderForm({
      schema,
      children: <Select name="peixe" label="Peixe" options={options} searchable />,
    })
    await user.click(screen.getByLabelText('Peixe'))
    await user.type(await screen.findByPlaceholderText('Buscar...'), 'cam')
    expect(screen.getByRole('option', { name: 'Camarão' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Salmão' })).not.toBeInTheDocument()
  })

  it('limpa a seleção', async () => {
    const { user } = renderForm({
      schema,
      defaultValues: { peixe: 'tilapia' },
      children: <Select name="peixe" label="Peixe" options={options} clearable placeholder="Selecione" />,
    })
    expect(screen.getByLabelText('Peixe')).toHaveTextContent('Tilápia')
    await user.click(screen.getByRole('button', { name: 'Limpar seleção' }))
    expect(screen.getByLabelText('Peixe')).toHaveTextContent('Selecione')
  })

  it('mostra erro quando obrigatório e vazio', async () => {
    const { submit } = renderForm({
      schema,
      children: <Select name="peixe" label="Peixe" options={options} />,
    })
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Escolha um peixe')
  })
})

describe('MultiSelect', () => {
  const schema = z.object({ peixes: z.array(z.string()) })

  it('seleciona várias opções como chips e remove um chip', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { peixes: [] },
      children: <MultiSelect name="peixes" label="Peixes" options={options} />,
    })
    await user.click(screen.getByLabelText('Peixes'))
    await user.click(await screen.findByRole('option', { name: 'Tilápia' }))
    await user.click(screen.getByRole('option', { name: 'Camarão' }))
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: 'Remover Tilápia' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remover Tilápia' }))
    expect(screen.queryByRole('button', { name: 'Remover Tilápia' })).not.toBeInTheDocument()
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ peixes: ['camarao'] }))
  })

  it('respeita o limite máximo desabilitando as demais opções', async () => {
    const { user } = renderForm({
      schema,
      defaultValues: { peixes: [] },
      children: <MultiSelect name="peixes" label="Peixes" options={options} max={2} />,
    })
    await user.click(screen.getByLabelText('Peixes'))
    await user.click(await screen.findByRole('option', { name: 'Tilápia' }))
    await user.click(screen.getByRole('option', { name: 'Salmão' }))
    expect(screen.getByRole('option', { name: 'Camarão' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('selecionar todos respeita o máximo e depois limpa todos', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { peixes: [] },
      children: <MultiSelect name="peixes" label="Peixes" options={options} max={2} selectAll />,
    })
    await user.click(screen.getByLabelText('Peixes'))
    await user.click(await screen.findByRole('option', { name: 'Selecionar todos' }))
    await user.keyboard('{Escape}')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ peixes: ['tilapia', 'salmao'] }))
    await user.click(screen.getByLabelText('Peixes'))
    await user.click(await screen.findByRole('option', { name: 'Limpar todos' }))
    await user.keyboard('{Escape}')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[1][0]).toEqual({ peixes: [] }))
  })
})
