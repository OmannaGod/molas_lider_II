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

interface AppSidebarProps {
  me: MeResponse
}

/** Item do menu no visual do postomolas: ativo em verde claro, hover verde. */
const itemClass = cn(
  'h-9 text-[13px] font-medium text-neutral-700 hover:bg-neutral-50 hover:text-primary',
  'data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-accent-foreground',
  'group-data-[collapsible=icon]:text-neutral-400',
)

/**
 * Menu lateral (shadcn Sidebar, collapsible="icon"). Desktop: fixo, recolhe para ícones com tooltip.
 * Mobile: não aparece; a navegação é o painel que desce da topbar (<MobileHeader>), como no jb.
 */
export function AppSidebar({ me }: AppSidebarProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const sections = filterNav(me)

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      {/*
        Eixo único: header, grupos e rodapé com px-3 (12px). A gota (28px) fica com pl-0.5 e os botões
        recolhidos (32px) começam em 12px: todos centralizados em x = 28px, o centro da sidebar recolhida (56px).
        Header h-14 com borda inferior, na mesma linha da topbar do conteúdo. O toggle fica na topbar.
      */}
      <SidebarHeader className="border-sidebar-border h-14 flex-row items-center border-b px-3 py-0">
        <Link
          to="/"
          aria-label={`${EMPRESA.nome} — início`}
          className="focus-visible:ring-sidebar-ring flex min-w-0 flex-1 items-center rounded-md pl-0.5 outline-none focus-visible:ring-2"
        >
          <SidebarBrand className="[&>span]:group-data-[collapsible=icon]:hidden" />
        </Link>
      </SidebarHeader>

      <SidebarContent className="scrollbar-none gap-4 py-3 group-data-[collapsible=icon]:pt-5">
        {sections.map((section, i) => (
          <SidebarGroup key={section.title ?? `s${i}`} className="px-3 py-0">
            {section.title && (
              <SidebarGroupLabel className="h-6 text-[10px] font-semibold tracking-widest text-neutral-300 uppercase">
                {section.title}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu>
                {section.items.map((item) =>
                  isGroupItem(item) ? (
                    <NavCollapsible key={item.label} item={item} pathname={pathname} />
                  ) : (
                    <SidebarMenuItem key={item.to}>
                      <SidebarMenuButton asChild isActive={isLinkActive(item.to, pathname)} tooltip={item.label} className={itemClass}>
                        <Link to={item.to}>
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

    </Sidebar>
  )
}

/** Item com subitens: expande/recolhe; abre sozinho quando a rota ativa está dentro. Recolhido: flyout. */
export function NavCollapsible({ item, pathname }: { item: NavGroupItem; pathname: string }) {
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
                <Link to={child.to}>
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
