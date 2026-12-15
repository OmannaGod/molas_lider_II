import type { MeResponse } from '@molas/shared'
import { ChevronsUpDown, LogOut } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from '@/components/ui/sidebar'
import { UserAvatar } from './user-avatar'

interface NavUserProps {
  me: MeResponse
  onSignOut: () => void
}

/** Rodapé da sidebar: avatar, nome e e-mail; o menu traz grupo e "Sair". Recolhida: só o avatar. */
export function NavUser({ me, onSignOut }: NavUserProps) {
  const { isMobile } = useSidebar()
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              tooltip={me.user.name}
              className="data-[state=open]:bg-sidebar-accent hover:bg-neutral-50"
              aria-label={`Menu do usuário: ${me.user.name}`}
            >
              <UserAvatar me={me} className="size-7 rounded-full" />
              <div className="grid min-w-0 flex-1 text-left leading-tight">
                <span className="truncate text-[13px] font-medium text-neutral-700">{me.user.name}</span>
                <span className="truncate text-[11px] text-neutral-400">{me.user.email}</span>
              </div>
              <ChevronsUpDown className="ml-auto size-4 text-neutral-400" aria-hidden="true" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side={isMobile ? 'top' : 'right'} align="end" sideOffset={8} className="w-56">
            <DropdownMenuLabel className="grid gap-0.5">
              <span className="truncate">{me.user.name}</span>
              <span className="text-muted-foreground truncate text-xs font-normal">{me.user.email}</span>
              {me.group && <span className="text-muted-foreground truncate text-xs font-normal">{me.group.name}</span>}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onSignOut}>
              <LogOut />
              Sair
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
