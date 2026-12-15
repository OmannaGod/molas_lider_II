import { screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { CheckboxGroup } from '@/components/form'
import { renderForm } from '@/test/render-form'

const groups = [
  { label: 'Usuários', options: [{ value: 'users.view', label: 'Ver' }, { value: 'users.manage', label: 'Gerenciar' }] },
  { label: 'Painel', options: [{ value: 'dashboard.view', label: 'Ver painel' }] },
]
const schema = z.object({ perms: z.array(z.string()) })

describe('CheckboxGroup', () => {
  it('marca e desmarca opções', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { perms: ['dashboard.view'] },
      children: <CheckboxGroup name="perms" label="Permissões" groups={groups} />,
    })
    await user.click(screen.getByRole('checkbox', { name: 'Gerenciar' }))
    await user.click(screen.getByRole('checkbox', { name: 'Ver painel' }))
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0]).toEqual({ perms: ['users.manage'] }))
  })

  it('marca todos do módulo', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { perms: [] },
      children: <CheckboxGroup name="perms" label="Permissões" groups={groups} />,
    })
    await user.click(screen.getByRole('checkbox', { name: 'Todas de Usuários' }))
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0].perms.sort()).toEqual(['users.manage', 'users.view']))
  })

  it('desabilitado não permite marcar', () => {
    renderForm({
      schema,
      defaultValues: { perms: [] },
      children: <CheckboxGroup name="perms" label="Permissões" groups={groups} disabled />,
    })
    expect(screen.getByRole('checkbox', { name: 'Gerenciar' })).toBeDisabled()
  })
})
