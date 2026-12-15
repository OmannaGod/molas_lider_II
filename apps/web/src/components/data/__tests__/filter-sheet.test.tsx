import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilterChips, FilterSheet } from '@/components/data'
import { TextInput } from '@/components/form'
import { TooltipProvider } from '@/components/ui/tooltip'

interface Draft {
  texto: string
}

function setup(values: Draft = { texto: '' }, activeCount = 0) {
  const onApply = vi.fn<(v: Draft) => void>()
  const user = userEvent.setup()
  render(
    <FilterSheet<Draft> values={values} emptyValues={{ texto: '' }} activeCount={activeCount} onApply={onApply}>
      <TextInput<Draft> name="texto" label="Texto" />
    </FilterSheet>,
    { wrapper: TooltipProvider },
  )
  return { onApply, user }
}

describe('FilterSheet', () => {
  it('gatilho só com ícone: aria-label Filtros e badge com a quantidade', () => {
    setup({ texto: 'x' }, 2)
    const trigger = screen.getByRole('button', { name: 'Filtros' })
    expect(trigger).toHaveTextContent(/^2$/)
    expect(trigger.querySelector('svg')).toBeInTheDocument()
  })

  it('sem filtros ativos não mostra badge nem texto', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Filtros' })).toHaveTextContent(/^$/)
  })

  it('mostra tooltip Filtros ao passar o mouse', async () => {
    const { user } = setup()
    await user.hover(screen.getByRole('button', { name: 'Filtros' }))
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Filtros')
  })

  it('valores são rascunho: só aplica ao clicar em Filtrar e fecha o painel', async () => {
    const { onApply, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Filtros' }))
    await user.type(await screen.findByLabelText('Texto'), 'abc')
    expect(onApply).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Filtrar' }))
    expect(onApply).toHaveBeenCalledWith({ texto: 'abc' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('fechar sem filtrar descarta o rascunho', async () => {
    const { onApply, user } = setup({ texto: 'aplicado' })
    await user.click(screen.getByRole('button', { name: 'Filtros' }))
    const input = await screen.findByLabelText('Texto')
    await user.clear(input)
    await user.type(input, 'rascunho')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', { name: 'Filtros' }))
    expect(await screen.findByLabelText('Texto')).toHaveValue('aplicado')
    expect(onApply).not.toHaveBeenCalled()
  })

  it('Limpar aplica os valores vazios e fecha', async () => {
    const { onApply, user } = setup({ texto: 'x' }, 1)
    await user.click(screen.getByRole('button', { name: 'Filtros' }))
    await user.click(await screen.findByRole('button', { name: 'Limpar' }))
    expect(onApply).toHaveBeenCalledWith({ texto: '' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})

describe('FilterChips', () => {
  it('remove um filtro pelo X', async () => {
    const onRemove = vi.fn<() => void>()
    render(<FilterChips chips={[{ key: 'a', label: 'Categoria: Bebidas', onRemove }]} />)
    expect(screen.getByText('Categoria: Bebidas')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remover filtro Categoria: Bebidas' }))
    expect(onRemove).toHaveBeenCalled()
  })

  it('sem chips não renderiza nada', () => {
    const { container } = render(<FilterChips chips={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
