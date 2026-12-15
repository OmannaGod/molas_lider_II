import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Outlet, createFileRoute, useNavigate } from '@tanstack/react-router'
import type { CSSProperties } from 'react'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { signOut } from '@/features/auth/auth-client'
import { requireAuth } from '@/features/auth/guards'
import { meQueryOptions } from '@/features/auth/me'
import { AppSidebar } from '@/features/layout/app-sidebar'
import { AppTopbar } from '@/features/layout/app-topbar'
import { MobileHeader } from '@/features/layout/mobile-nav'

/** Larguras da sidebar como no postomolas: 224px aberta, 56px recolhida. */
const SIDEBAR_STYLE = { '--sidebar-width': '14rem', '--sidebar-width-icon': '3.5rem' } as CSSProperties

/** Layout autenticado: exige sessão. Desktop: sidebar recolhível + topbar (toggle, breadcrumb, usuário). Mobile: topbar com menu que desce do topo. */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location }) => {
    await requireAuth(context.queryClient, location.href)
  },
  component: AppLayout,
})

function AppLayout() {
  const { data: me } = useSuspenseQuery(meQueryOptions)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    queryClient.clear()
    await navigate({ to: '/login', replace: true })
  }

  return (
    <SidebarProvider style={SIDEBAR_STYLE}>
      <AppSidebar me={me} />
      {/* Altura fixa da tela: a página não rola; cada tela rola só o próprio conteúdo (PageLayout). */}
      <SidebarInset className="h-dvh overflow-hidden md:h-svh">
        <MobileHeader me={me} onSignOut={handleSignOut} />
        <AppTopbar me={me} onSignOut={handleSignOut} />
        <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto p-4 md:p-6 lg:p-8">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
