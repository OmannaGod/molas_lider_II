import { screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { CurrencyInput, TreeSelect } from '@/components/form'
import type { TreeNode } from '@/lib/tree'
import { renderForm } from '@/test/render-form'

describe('CurrencyInput', () => {
  const schema = z.object({ valor: z.string().min(1, 'Informe o valor') })

  it('mascara em BRL e envia string decimal', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { valor: '' },
      children: <CurrencyInput name="valor" label="Valor" />,
    })
    const input = screen.getByLabelText('Valor')
    await user.type(input, '123456')
    expect(input).toHaveValue('1.234,56')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ valor: '1234.56' }))
  })

  it('mostra valor inicial e apagar tudo esvazia', async () => {
    const { user, submit } = renderForm({
      schema,
      defaultValues: { valor: '89.9' },
      children: <CurrencyInput name="valor" label="Valor" />,
    })
    const input = screen.getByLabelText('Valor')
    expect(input).toHaveValue('89,90')
    await user.clear(input)
    expect(input).toHaveValue('')
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Informe o valor')
  })

  it('colar "1.234,56" mantém os centavos', async () => {
    const { user } = renderForm({
      schema,
      defaultValues: { valor: '' },
      children: <CurrencyInput name="valor" label="Valor" />,
    })
    const input = screen.getByLabelText('Valor')
    await user.click(input)
    await user.paste('1.234,56')
    expect(input).toHaveValue('1.234,56')
  })
})

describe('TreeSelect (2 níveis)', () => {
  const tree: TreeNode[] = [
    { id: 'insumos', label: 'Insumos', children: [{ id: 'proteina', label: 'Proteína' }, { id: 'bebidas', label: 'Bebidas' }] },
    { id: 'fixas', label: 'Despesas fixas', children: [{ id: 'aluguel', label: 'Aluguel' }] },
  ]
  const schema = z.object({ cat: z.string().min(1, 'Escolha a categoria') })

  it('categoria é título do grupo; subcategoria selecionável e exibida como caminho', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { cat: '' },
      children: <TreeSelect name="cat" label="Categoria" nodes={tree} />,
    })
    await user.click(screen.getByLabelText('Categoria'))
    expect(await screen.findByRole('option', { name: 'Proteína' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Insumos' })).not.toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Insumos' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Proteína' }))
    expect(screen.getByLabelText('Categoria')).toHaveTextContent('Insumos › Proteína')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ cat: 'proteina' }))
  })

  it('busca pelo nome da categoria mostra as subcategorias dela', async () => {
    const { user } = renderForm({
      schema,
      defaultValues: { cat: '' },
      children: <TreeSelect name="cat" label="Categoria" nodes={tree} />,
    })
    await user.click(screen.getByLabelText('Categoria'))
    await user.type(await screen.findByPlaceholderText('Buscar...'), 'fixas')
    expect(screen.getByRole('option', { name: 'Aluguel' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Proteína' })).not.toBeInTheDocument()
  })

  it('categoria sem subcategorias não é selecionável', async () => {
    const { user } = renderForm({
      schema,
      defaultValues: { cat: '' },
      children: <TreeSelect name="cat" label="Categoria" nodes={[...tree, { id: 'vazia', label: 'Sem filhas' }]} />,
    })
    await user.click(screen.getByLabelText('Categoria'))
    await screen.findByRole('option', { name: 'Proteína' })
    expect(screen.queryByRole('option', { name: 'Sem filhas' })).not.toBeInTheDocument()
  })

  it('selectableGroups: a categoria também pode ser escolhida (filtro)', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { cat: '' },
      children: <TreeSelect name="cat" label="Categoria" nodes={tree} selectableGroups />,
    })
    await user.click(screen.getByLabelText('Categoria'))
    await user.click(await screen.findByRole('option', { name: 'Todas de Insumos' }))
    expect(screen.getByLabelText('Categoria')).toHaveTextContent('Insumos')
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ cat: 'insumos' }))
  })

  it('valor fora da lista (ex.: categoria inativa) mostra o fallbackLabel', () => {
    renderForm({
      schema,
      defaultValues: { cat: 'antiga' },
      children: <TreeSelect name="cat" label="Categoria" nodes={tree} fallbackLabel="Insumos › Antiga (inativa)" />,
    })
    expect(screen.getByLabelText('Categoria')).toHaveTextContent('Insumos › Antiga (inativa)')
  })

  it('mostra o caminho do valor inicial', () => {
    renderForm({
      schema,
      defaultValues: { cat: 'aluguel' },
      children: <TreeSelect name="cat" label="Categoria" nodes={tree} />,
    })
    expect(screen.getByLabelText('Categoria')).toHaveTextContent('Despesas fixas › Aluguel')
  })
})
