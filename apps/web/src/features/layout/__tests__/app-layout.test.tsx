import type { MeResponse } from '@molas/shared'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppSidebar } from '@/features/layout/app-sidebar'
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
const originalWidth = window.innerWidth
const setWidth = (w: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: w })

async function renderAt(pathname: string, user: MeResponse = me(true)) {
  const onSignOut = vi.fn<() => void>()
  const rootRoute = createRootRoute({
    component: () => (
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar me={user} onSignOut={onSignOut} />
          <SidebarInset>
            <MobileHeader me={user} />
            <Outlet />
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    ),
  })
  const children = PATHS.map((path) => createRoute({ getParentRoute: () => rootRoute, path, component: () => <p>página {path}</p> }))
  const router = createRouter({ routeTree: rootRoute.addChildren(children), history: createMemoryHistory({ initialEntries: [pathname] }) })
  render(<RouterProvider router={router} />)
  await screen.findByText(`página ${pathname}`)
  return { onSignOut, router, ue: userEvent.setup() }
}

describe('layout desktop (sidebar)', () => {
  it('admin: tópicos, itens e item ativo', async () => {
    await renderAt('/clientes')
    for (const t of ['Oficina', 'Cadastros', 'Administração']) expect(screen.getByText(t)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clientes' })).toHaveAttribute('data-active', 'true')
    expect(screen.getByRole('link', { name: 'Ordens de Serviço' })).toHaveAttribute('data-active', 'false')
  })

  it('sem permissão o link some; não admin não vê Administração', async () => {
    await renderAt('/', me(false, ['clientes.ver', 'usuarios.ver']))
    expect(screen.queryByText('Administração')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ordens de Serviço' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clientes' })).toBeInTheDocument()
  })

  it('recolhe e expande pelo hambúrguer', async () => {
    const { ue } = await renderAt('/')
    const sidebar = document.querySelector<HTMLElement>('[data-slot="sidebar"]')!
    await ue.click(within(sidebar).getByRole('button', { name: 'Recolher menu' }))
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    await ue.click(within(sidebar).getByRole('button', { name: 'Expandir menu' }))
    expect(sidebar).toHaveAttribute('data-state', 'expanded')
  })

  it('rodapé do usuário: nome, e-mail e Sair no menu', async () => {
    const { ue, onSignOut } = await renderAt('/')
    expect(screen.getByText('lucas@molas.com')).toBeInTheDocument()
    await ue.click(screen.getByRole('button', { name: /Menu do usuário/ }))
    await ue.click(await screen.findByRole('menuitem', { name: 'Sair' }))
    expect(onSignOut).toHaveBeenCalled()
  })
})

describe('layout mobile (topbar + Sheet)', () => {
  beforeEach(() => setWidth(375))
  afterEach(() => setWidth(originalWidth))

  it('topbar com logo, iniciais e menu; o menu abre o Sheet e fecha ao navegar', async () => {
    const { ue, router } = await renderAt('/')
    expect(screen.getByRole('link', { name: /Molas Líder — início/ })).toBeInTheDocument()
    expect(screen.getByText('LS')).toBeInTheDocument()
    await ue.click(screen.getByRole('button', { name: 'Abrir menu' }))
    const sheet = await screen.findByRole('dialog')
    await ue.click(within(sheet).getByRole('link', { name: 'Cobranças' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/cobrancas'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
