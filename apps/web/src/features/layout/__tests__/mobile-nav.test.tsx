import type { MeResponse } from '@molas/shared'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MobileHeader } from '@/features/layout/mobile-nav'

const ALL = ['ordens_servico.ver', 'cobrancas.ver', 'clientes.ver', 'colaboradores.ver', 'usuarios.ver', 'grupos.ver']

const me = (admin: boolean, permissions = ALL): MeResponse => ({
  user: { id: '1', name: 'Lucas Pereira da Silva', email: 'lucas@molas.com' },
  group: admin ? { id: 'g', name: 'Administrador', isSystem: true } : null,
  role: null,
  isAdmin: admin,
  permissions,
})

const PATHS = ['/', '/ordens-servico', '/cobrancas', '/clientes', '/colaboradores', '/usuarios', '/grupos']

async function renderAt(pathname: string, user: MeResponse = me(true)) {
  const onSignOut = vi.fn<() => void>()
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <MobileHeader me={user} onSignOut={onSignOut} />
        <Outlet />
      </>
    ),
  })
  const children = PATHS.map((path) =>
    createRoute({ getParentRoute: () => rootRoute, path, component: () => <p>página {path}</p> }),
  )
  const router = createRouter({
    routeTree: rootRoute.addChildren(children),
    history: createMemoryHistory({ initialEntries: [pathname] }),
  })
  render(<RouterProvider router={router} />)
  const toggle = await screen.findByRole('button', { name: 'Abrir menu' })
  return { toggle, onSignOut, router, ue: userEvent.setup() }
}

const panel = () => screen.queryByRole('dialog', { name: 'Menu' })

describe('MobileHeader', () => {
  it('mostra logo, iniciais e o botão do menu fechado', async () => {
    const { toggle } = await renderAt('/')
    expect(screen.getByRole('link', { name: /Molas Líder/ })).toBeInTheDocument()
    expect(screen.getByText('LS')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(panel()).not.toBeInTheDocument()
  })

  it('abre e fecha pelo botão (Menu/X)', async () => {
    const { toggle, ue } = await renderAt('/')
    await ue.click(toggle)
    expect(panel()).toBeInTheDocument()
    const close = screen.getByRole('button', { name: 'Fechar menu' })
    expect(close).toHaveAttribute('aria-expanded', 'true')
    await ue.click(close)
    expect(panel()).not.toBeInTheDocument()
  })

  it('fecha com Esc e clicando no overlay', async () => {
    const { toggle, ue } = await renderAt('/')
    await ue.click(toggle)
    await ue.keyboard('{Escape}')
    expect(panel()).not.toBeInTheDocument()
    await ue.click(screen.getByRole('button', { name: 'Abrir menu' }))
    await ue.click(screen.getByTestId('mobile-nav-overlay'))
    expect(panel()).not.toBeInTheDocument()
  })

  it('clicar num link navega e fecha o painel', async () => {
    const { toggle, ue, router } = await renderAt('/')
    await ue.click(toggle)
    await ue.click(screen.getByRole('link', { name: 'Cobranças' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/cobrancas'))
    expect(panel()).not.toBeInTheDocument()
  })

  it('admin vê as seções e o item ativo destacado', async () => {
    const { toggle, ue } = await renderAt('/clientes')
    await ue.click(toggle)
    const nav = panel()!
    expect(nav).toHaveTextContent('Oficina')
    expect(nav).toHaveTextContent('Cadastros')
    expect(nav).toHaveTextContent('Administração')
    expect(screen.getByRole('link', { name: 'Usuários' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clientes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Ordens de Serviço' })).not.toHaveAttribute('aria-current')
  })

  it('não admin não vê Administração; sem permissão o link some', async () => {
    const { toggle, ue } = await renderAt('/', me(false, ['clientes.ver', 'usuarios.ver']))
    await ue.click(toggle)
    expect(panel()).not.toHaveTextContent('Administração')
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ordens de Serviço' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clientes' })).toBeInTheDocument()
  })

  it('rodapé com nome, e-mail e Sair', async () => {
    const { toggle, ue, onSignOut } = await renderAt('/')
    await ue.click(toggle)
    expect(panel()).toHaveTextContent('Lucas Pereira da Silva')
    expect(panel()).toHaveTextContent('lucas@molas.com')
    await ue.click(screen.getByRole('button', { name: 'Sair' }))
    expect(onSignOut).toHaveBeenCalled()
  })
})
