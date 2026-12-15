import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FilterSelect, SearchInput } from '@/components/data'

describe('SearchInput', () => {
  it('chama onSearch só depois do debounce, com texto aparado', async () => {
    const onSearch = vi.fn<(v: string) => void>()
    render(<SearchInput value="" onSearch={onSearch} placeholder="Buscar usuário" delay={30} />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar usuário' }), ' ana ')
    expect(onSearch).not.toHaveBeenCalledWith('ana')
    await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith('ana'))
    expect(onSearch).toHaveBeenCalledTimes(1)
  })

  it('limpar busca', async () => {
    const onSearch = vi.fn<(v: string) => void>()
    render(<SearchInput value="ana" onSearch={onSearch} placeholder="Buscar" delay={10} />)
    await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
    await waitFor(() => expect(onSearch).toHaveBeenLastCalledWith(''))
  })
})

describe('FilterSelect', () => {
  it('escolhe e limpa o filtro', async () => {
    const onChange = vi.fn<(v: string | undefined) => void>()
    const { rerender } = render(
      <FilterSelect label="Grupo" allLabel="Todos os grupos" options={[{ value: 'g1', label: 'Garçons' }]} value={undefined} onChange={onChange} />,
    )
    const trigger = screen.getByRole('combobox', { name: 'Grupo' })
    expect(trigger).toHaveTextContent('Todos os grupos')
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('option', { name: 'Garçons' }))
    expect(onChange).toHaveBeenLastCalledWith('g1')
    rerender(
      <FilterSelect label="Grupo" allLabel="Todos os grupos" options={[{ value: 'g1', label: 'Garçons' }]} value="g1" onChange={onChange} />,
    )
    await userEvent.click(screen.getByRole('combobox', { name: 'Grupo' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Todos os grupos' }))
    expect(onChange).toHaveBeenLastCalledWith(undefined)
  })
})
