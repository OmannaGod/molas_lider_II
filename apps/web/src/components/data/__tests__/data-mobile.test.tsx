import type { ColumnDef } from '@tanstack/react-table'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CreateButton, DataPagination, DataTable } from '@/components/data'

interface Row {
  id: string
  name: string
}
const columns: ColumnDef<Row>[] = [{ accessorKey: 'name', header: 'Nome' }]
const card = (r: Row) => <strong>{r.name}</strong>

const originalWidth = window.innerWidth
const setWidth = (w: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: w })

describe('mobile (< 768px)', () => {
  beforeEach(() => setWidth(375))
  afterEach(() => setWidth(originalWidth))

  describe('DataTable com renderCard', () => {
    it('cada linha vira um card (sem tabela)', async () => {
      render(<DataTable columns={columns} data={[{ id: '1', name: 'Ana' }, { id: '2', name: 'Bia' }]} getRowId={(r) => r.id} renderCard={card} />)
      const list = await screen.findByRole('list', { name: 'Registros' })
      expect(within(list).getAllByRole('listitem')).toHaveLength(2)
      expect(within(list).getByText('Ana')).toBeInTheDocument()
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
    })

    it('carregando, vazio e erro também em cards', async () => {
      const { rerender } = render(<DataTable columns={columns} isLoading renderCard={card} />)
      expect(await screen.findAllByTestId('card-skeleton')).not.toHaveLength(0)
      rerender(<DataTable columns={columns} data={[]} emptyText="Nada aqui." renderCard={card} />)
      expect(screen.getByText('Nada aqui.')).toBeInTheDocument()
      const onRetry = vi.fn<() => void>()
      rerender(<DataTable columns={columns} error={new Error('x')} onRetry={onRetry} renderCard={card} />)
      await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
      expect(onRetry).toHaveBeenCalled()
    })

    it('sem renderCard continua tabela', async () => {
      render(<DataTable columns={columns} data={[{ id: '1', name: 'Ana' }]} />)
      expect(await screen.findByRole('table')).toBeInTheDocument()
    })
  })

  describe('DataPagination compacta', () => {
    it('anterior / "Página X de Y" / próxima', async () => {
      const onPageChange = vi.fn<(p: number) => void>()
      render(<DataPagination page={2} pageSize={15} total={50} onPageChange={onPageChange} />)
      expect(await screen.findByText('Página 2 de 4')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Página 3' })).not.toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
      expect(onPageChange).toHaveBeenLastCalledWith(3)
      await userEvent.click(screen.getByRole('button', { name: 'Página anterior' }))
      expect(onPageChange).toHaveBeenLastCalledWith(1)
    })

    it('uma página só: sem navegação', async () => {
      render(<DataPagination page={1} pageSize={20} total={5} onPageChange={() => {}} />)
      await screen.findByText(/Mostrando/)
      expect(screen.queryByText(/Página 1 de 1/)).not.toBeInTheDocument()
    })
  })

  it('CreateButton: só ícone no mobile, nome acessível mantido', async () => {
    const onClick = vi.fn<() => void>()
    render(<CreateButton label="Nova despesa" onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Nova despesa' })
    expect(within(button).getByText('Nova despesa')).toHaveClass('max-md:sr-only')
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalled()
  })
})
