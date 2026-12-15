import type { Group, PermissionCatalogResponse } from '@molas/shared'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GroupFormDialog } from '@/features/groups/group-form-dialog'

const catalog: PermissionCatalogResponse = {
  modules: [
    { module: 'clientes', label: 'Clientes e veículos', permissions: [{ key: 'clientes.ver', label: 'Ver clientes e veículos' }] },
    {
      module: 'access',
      label: 'Usuários e grupos',
      permissions: [
        { key: 'usuarios.ver', label: 'Gerenciar usuários' },
        { key: 'grupos.ver', label: 'Gerenciar grupos e permissões' },
      ],
    },
  ],
}
const base: Group = {
  id: 'g1',
  name: 'Garçons',
  description: 'Salão',
  isSystem: false,
  permissions: ['clientes.ver'],
  userCount: 2,
  createdAt: '',
  updatedAt: '',
}

describe('GroupFormDialog', () => {
  it('criar: envia nome, descrição e permissões', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() => Promise.resolve())
    render(<GroupFormDialog open onOpenChange={() => {}} catalog={catalog} onSubmit={onSubmit} />)
    expect(screen.getByRole('dialog', { name: 'Novo grupo' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Nome/), 'Cozinha')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Ver clientes e veículos' }))
    await userEvent.click(screen.getByRole('button', { name: 'Criar grupo' }))
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ name: 'Cozinha', description: null, permissions: ['clientes.ver'] }),
    )
  })

  it('editar: preenche permissões existentes', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() => Promise.resolve())
    render(<GroupFormDialog open onOpenChange={() => {}} catalog={catalog} group={base} onSubmit={onSubmit} />)
    expect(screen.getByRole('checkbox', { name: 'Ver clientes e veículos' })).toBeChecked()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Gerenciar usuários' }))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        name: 'Garçons',
        description: 'Salão',
        permissions: ['clientes.ver', 'usuarios.ver'],
      }),
    )
  })

  it('grupo de sistema: nome e permissões bloqueados, envia só a descrição', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() => Promise.resolve())
    const admin: Group = { ...base, name: 'Administrador', isSystem: true, permissions: ['clientes.ver', 'usuarios.ver', 'grupos.ver'] }
    render(<GroupFormDialog open onOpenChange={() => {}} catalog={catalog} group={admin} onSubmit={onSubmit} />)
    expect(screen.getByText('Sistema')).toBeInTheDocument()
    expect(screen.getByLabelText(/Nome/)).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Gerenciar usuários' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/Descrição/), '!')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ description: 'Salão!' }))
  })
})
