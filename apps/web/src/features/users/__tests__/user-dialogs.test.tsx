import type { User } from '@molas/shared'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PasswordDialog } from '@/features/users/password-dialog'
import { UserFormDialog } from '@/features/users/user-form-dialog'
import { HttpError } from '@/lib/api'

const groups = [
  { value: 'g1', label: 'Administrador' },
  { value: 'g2', label: 'Garçons' },
]
const user: User = {
  id: 'u1',
  name: 'Ana Souza',
  email: 'ana@jb.local',
  active: true,
  group: { id: 'g2', name: 'Garçons', isSystem: false },
  createdAt: '',
  updatedAt: '',
}

describe('UserFormDialog', () => {
  it('criar: senhas diferentes mostram erro', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>()
    render(<UserFormDialog open onOpenChange={() => {}} groupOptions={groups} onSubmit={onSubmit} />)
    expect(screen.getByRole('dialog', { name: 'Novo usuário' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/Nome/), 'Bruno')
    await userEvent.type(screen.getByLabelText(/E-mail/), 'bruno@jb.local')
    await userEvent.type(screen.getByLabelText(/^Senha/), 'segredo123')
    await userEvent.type(screen.getByLabelText(/Confirmar senha/), 'outra1234')
    await userEvent.click(screen.getByRole('button', { name: 'Criar usuário' }))
    expect(await screen.findByText('As senhas não conferem')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('criar: envia dados válidos sem confirmar senha', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() => Promise.resolve())
    const onOpenChange = vi.fn<(o: boolean) => void>()
    render(<UserFormDialog open onOpenChange={onOpenChange} groupOptions={groups} onSubmit={onSubmit} />)
    await userEvent.type(screen.getByLabelText(/Nome/), 'Bruno')
    await userEvent.type(screen.getByLabelText(/E-mail/), 'Bruno@JB.local')
    await userEvent.type(screen.getByLabelText(/^Senha/), 'segredo123')
    await userEvent.type(screen.getByLabelText(/Confirmar senha/), 'segredo123')
    await userEvent.click(screen.getByLabelText(/Grupo/))
    await userEvent.click(await screen.findByRole('option', { name: 'Garçons' }))
    await userEvent.click(screen.getByRole('button', { name: 'Criar usuário' }))
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ name: 'Bruno', email: 'bruno@jb.local', password: 'segredo123', groupId: 'g2' }),
    )
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('editar: preenche dados e mostra erro de e-mail da API no campo', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() =>
      Promise.reject(new HttpError({ status: 409, code: 'EMAIL_IN_USE', message: 'Este e-mail já está em uso' })),
    )
    render(<UserFormDialog open onOpenChange={() => {}} groupOptions={groups} user={user} onSubmit={onSubmit} />)
    expect(screen.getByRole('dialog', { name: 'Editar usuário' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Nome/)).toHaveValue('Ana Souza')
    expect(screen.queryByLabelText(/^Senha/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Este e-mail já está em uso')).toBeInTheDocument()
    expect(screen.getByLabelText(/E-mail/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('editar: erro geral da API aparece no dialog', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() =>
      Promise.reject(new HttpError({ status: 409, code: 'LAST_ADMIN', message: 'Não é possível remover o último administrador' })),
    )
    render(<UserFormDialog open onOpenChange={() => {}} groupOptions={groups} user={user} onSubmit={onSubmit} />)
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Não é possível remover o último administrador')).toBeInTheDocument()
  })
})

describe('PasswordDialog', () => {
  it('confere a confirmação e envia só a senha', async () => {
    const onSubmit = vi.fn<(v: { password: string }) => Promise<void>>(() => Promise.resolve())
    render(<PasswordDialog open onOpenChange={() => {}} userName="Ana Souza" onSubmit={onSubmit} />)
    expect(screen.getByRole('dialog', { name: 'Trocar senha' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/^Nova senha/), 'novasenha1')
    await userEvent.type(screen.getByLabelText(/Confirmar/), 'novasenha2')
    await userEvent.click(screen.getByRole('button', { name: 'Trocar senha' }))
    expect(await screen.findByText('As senhas não conferem')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText(/Confirmar/))
    await userEvent.type(screen.getByLabelText(/Confirmar/), 'novasenha1')
    await userEvent.click(screen.getByRole('button', { name: 'Trocar senha' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ password: 'novasenha1' }))
  })
})
