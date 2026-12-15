import type { ColumnDef } from '@tanstack/react-table'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog, DataPagination, DataTable, RowActions } from '@/components/data'
import { HttpError } from '@/lib/api'

interface Row {
  id: string
  name: string
}
const columns: ColumnDef<Row>[] = [{ accessorKey: 'name', header: 'Nome' }]

describe('DataTable', () => {
  it('mostra cabeçalho e linhas', () => {
    render(<DataTable columns={columns} data={[{ id: '1', name: 'Ana' }]} />)
    expect(screen.getByRole('columnheader', { name: 'Nome' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Ana' })).toBeInTheDocument()
  })
  it('estado carregando', () => {
    render(<DataTable columns={columns} isLoading />)
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getAllByTestId('row-skeleton').length).toBeGreaterThan(0)
  })
  it('estado vazio', () => {
    render(<DataTable columns={columns} data={[]} emptyText="Nenhum usuário encontrado." />)
    expect(screen.getByText('Nenhum usuário encontrado.')).toBeInTheDocument()
  })
  it('estado de erro com tentar de novo', async () => {
    const onRetry = vi.fn<() => void>()
    render(
      <DataTable columns={columns} error={new HttpError({ status: 500, code: 'X', message: 'Falhou' })} onRetry={onRetry} />,
    )
    expect(screen.getByText('Falhou')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(onRetry).toHaveBeenCalled()
  })
})

describe('DataPagination', () => {
  it('mostra intervalo e navega', async () => {
    const onPageChange = vi.fn<(p: number) => void>()
    render(<DataPagination page={1} pageSize={20} total={95} onPageChange={onPageChange} />)
    expect(screen.getByText('Mostrando 1–20 de 95')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Próxima página' }))
    expect(onPageChange).toHaveBeenCalledWith(2)
    await userEvent.click(screen.getByRole('button', { name: 'Página 5' }))
    expect(onPageChange).toHaveBeenCalledWith(5)
    expect(screen.getByRole('button', { name: 'Página 1' })).toHaveAttribute('aria-current', 'page')
  })
  it('última página desabilita próxima', () => {
    render(<DataPagination page={5} pageSize={20} total={95} onPageChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled()
  })
})

describe('ConfirmDialog', () => {
  it('confirma e fecha', async () => {
    const onConfirm = vi.fn<() => Promise<void>>(() => Promise.resolve())
    const onOpenChange = vi.fn<(o: boolean) => void>()
    render(
      <ConfirmDialog open onOpenChange={onOpenChange} title="Excluir usuário?" description="Ação permanente." confirmLabel="Excluir" onConfirm={onConfirm} />,
    )
    expect(screen.getByRole('alertdialog', { name: 'Excluir usuário?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(onConfirm).toHaveBeenCalled()
  })
  it('erro mantém aberto e mostra mensagem', async () => {
    const onConfirm = vi.fn<() => Promise<void>>(() =>
      Promise.reject(new HttpError({ status: 409, code: 'CONFLICT', message: 'Grupo possui usuários' })),
    )
    const onOpenChange = vi.fn<(o: boolean) => void>()
    render(<ConfirmDialog open onOpenChange={onOpenChange} title="Excluir?" confirmLabel="Excluir" onConfirm={onConfirm} />)
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }))
    expect(await screen.findByText('Grupo possui usuários')).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })
})

describe('RowActions', () => {
  it('abre menu e executa ação; ação desabilitada não executa', async () => {
    const onEdit = vi.fn<() => void>()
    const onDelete = vi.fn<() => void>()
    render(
      <RowActions
        label="Ações de Ana"
        actions={[
          { label: 'Editar', onSelect: onEdit },
          { label: 'Excluir', onSelect: onDelete, destructive: true, disabled: true },
        ]}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ações de Ana' }))
    expect(await screen.findByRole('menuitem', { name: 'Excluir' })).toHaveAttribute('data-disabled')
    await userEvent.click(screen.getByRole('menuitem', { name: 'Editar' }))
    expect(onEdit).toHaveBeenCalled()
  })
})
