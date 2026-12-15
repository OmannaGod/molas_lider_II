import type { MeResponse } from '@molas/shared'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppSidebar } from '@/features/layout/app-sidebar'
import { AppTopbar } from '@/features/layout/app-topbar'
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
      <TooltipProvider>
        <SidebarProvider>
          <AppSidebar me={user} />
          <SidebarInset>
            <MobileHeader me={user} onSignOut={onSignOut} />
            <AppTopbar me={user} onSignOut={onSignOut} />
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
    const sidebar = document.querySelector<HTMLElement>('[data-slot="sidebar"]')!
    for (const t of ['Oficina', 'Cadastros', 'Administração']) expect(within(sidebar).getByText(t)).toBeInTheDocument()
    expect(within(sidebar).getByRole('link', { name: 'Clientes' })).toHaveAttribute('data-active', 'true')
    expect(within(sidebar).getByRole('link', { name: 'Ordens de Serviço' })).toHaveAttribute('data-active', 'false')
  })

  it('sem permissão o link some; não admin não vê Administração', async () => {
    await renderAt('/', me(false, ['clientes.ver', 'usuarios.ver']))
    expect(screen.queryByText('Administração')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Usuários' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ordens de Serviço' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Clientes' })).toBeInTheDocument()
  })

  it('recolhe e expande pelo hambúrguer', async () => {
    const { ue } = await renderAt('/clientes')
    const sidebar = document.querySelector<HTMLElement>('[data-slot="sidebar"]')!
    // o toggle fica na topbar, não no header do sidebar
    expect(within(sidebar).queryByRole('button', { name: /menu$/ })).not.toBeInTheDocument()
    const topbar = screen.getByRole('navigation', { name: 'breadcrumb' }).closest('header')!
    await ue.click(within(topbar).getByRole('button', { name: 'Recolher menu' }))
    expect(sidebar).toHaveAttribute('data-state', 'collapsed')
    await ue.click(within(topbar).getByRole('button', { name: 'Expandir menu' }))
    expect(sidebar).toHaveAttribute('data-state', 'expanded')
  })

  it('breadcrumb da topbar: SEÇÃO / Tela atual', async () => {
    await renderAt('/clientes')
    const crumb = screen.getByRole('navigation', { name: 'breadcrumb' })
    expect(within(crumb).getByText('Cadastros')).toBeInTheDocument()
    expect(within(crumb).getByText('Clientes')).toHaveAttribute('aria-current', 'page')
  })

  it('menu do usuário na topbar: nome, e-mail e Sair', async () => {
    const { ue, onSignOut } = await renderAt('/clientes')
    const topbar = screen.getByRole('navigation', { name: 'breadcrumb' }).closest('header')!
    await ue.click(within(topbar).getByRole('button', { name: /Menu do usuário/ }))
    expect(within(await screen.findByRole('menu')).getByText('lucas@molas.com')).toBeInTheDocument()
    await ue.click(await screen.findByRole('menuitem', { name: 'Sair' }))
    expect(onSignOut).toHaveBeenCalled()
  })
})
