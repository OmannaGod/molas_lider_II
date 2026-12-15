import type { MeResponse } from '@molas/shared'
import { Link, useRouterState } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import { useState } from 'react'
import { SidebarBrand } from './sidebar-brand'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { EMPRESA } from '@/config/empresa'
import { cn } from '@/lib/utils'
import { type NavGroupItem, containsActive, filterNav, isGroupItem, isLinkActive } from './nav'
import { NavUser } from './nav-user'
import { SidebarToggle } from './sidebar-toggle'

interface AppSidebarProps {
  me: MeResponse
  onSignOut: () => void
}

/** Item do menu no visual do postomolas: ativo em verde claro, hover verde. */
const itemClass = cn(
  'h-9 text-[13px] font-medium text-neutral-700 hover:bg-neutral-50 hover:text-primary',
  'data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground',
  'group-data-[collapsible=icon]:text-neutral-400',
)

/**
 * Menu lateral (shadcn Sidebar, collapsible="icon"). Desktop: fixo, recolhe para ícones com tooltip.
 * Mobile: o próprio Sidebar vira Sheet, aberto pelo botão da topbar (<MobileHeader>).
 */
export function AppSidebar({ me, onSignOut }: AppSidebarProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { isMobile, setOpenMobile } = useSidebar()
  const sections = filterNav(me)
  // Mobile: fecha o Sheet ao escolher um item (mesmo se for a rota atual).
  const onNavigate = () => isMobile && setOpenMobile(false)

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader className="border-sidebar-border h-14 flex-row items-center gap-1 border-b px-3 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-2">
        <Link
          to="/"
          onClick={onNavigate}
          aria-label={`${EMPRESA.nome} — início`}
          className="focus-visible:ring-sidebar-ring flex min-w-0 flex-1 items-center rounded-md pl-1 outline-none focus-visible:ring-2 group-data-[collapsible=icon]:hidden"
        >
          <SidebarBrand />
        </Link>
        {!isMobile && <SidebarToggle />}
      </SidebarHeader>

      <SidebarContent className="scrollbar-none gap-4 py-2">
        {sections.map((section, i) => (
          <SidebarGroup key={section.title ?? `s${i}`} className="py-0">
            {section.title && (
              <SidebarGroupLabel className="h-6 text-[10px] font-semibold tracking-widest text-neutral-300 uppercase">
                {section.title}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) =>
                  isGroupItem(item) ? (
                    <NavCollapsible key={item.label} item={item} pathname={pathname} onNavigate={onNavigate} />
                  ) : (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton asChild isActive={isLinkActive(item.to, pathname)} tooltip={item.label} className={itemClass}>
                        <Link to={item.to} onClick={onNavigate}>
                          {item.icon && <item.icon />}
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ),
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
        {sections.length === 0 && (
          <p className="text-muted-foreground px-4 py-2 text-xs group-data-[collapsible=icon]:hidden">Nenhum módulo liberado para o seu perfil.</p>
        )}
      </SidebarContent>

      <SidebarFooter className="border-sidebar-border border-t">
        <NavUser me={me} onSignOut={onSignOut} />
      </SidebarFooter>
    </Sidebar>
  )
}

/** Item com subitens: expande/recolhe; abre sozinho quando a rota ativa está dentro. Recolhido: flyout. */
export function NavCollapsible({ item, pathname, onNavigate }: { item: NavGroupItem; pathname: string; onNavigate?: () => void }) {
  const { state, isMobile } = useSidebar()
  const active = containsActive(item, pathname)
  const [open, setOpen] = useState(active)
  const [prevActive, setPrevActive] = useState(active)
  if (active !== prevActive) {
    setPrevActive(active)
    if (active) setOpen(true)
  }

  if (state === 'collapsed' && !isMobile) {
    return (
      <SidebarMenuItem>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton isActive={active} tooltip={item.label} className={itemClass}>
              <item.icon />
              <span>{item.label}</span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" sideOffset={8} className="min-w-48">
            <DropdownMenuLabel>{item.label}</DropdownMenuLabel>
            {item.children.map((child) => (
              <DropdownMenuItem key={child.to} asChild className={cn(isLinkActive(child.to, pathname) && 'text-primary font-medium')}>
                <Link to={child.to}>{child.label}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    )
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton onClick={() => setOpen((o) => !o)} aria-expanded={open} isActive={active && !open} className={itemClass}>
        <item.icon />
        <span>{item.label}</span>
        <ChevronDown className={cn('ml-auto size-3 transition-transform duration-200', open && 'rotate-180')} aria-hidden="true" />
      </SidebarMenuButton>
      {open && (
        <SidebarMenuSub className="animate-in fade-in-0 slide-in-from-top-1 duration-200">
          {item.children.map((child) => (
            <SidebarMenuSubItem key={child.to}>
              <SidebarMenuSubButton asChild isActive={isLinkActive(child.to, pathname)} className={itemClass}>
                <Link to={child.to} onClick={onNavigate}>
                  <span>{child.label}</span>
                </Link>
              </SidebarMenuSubButton>
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      )}
    </SidebarMenuItem>
  )
}
