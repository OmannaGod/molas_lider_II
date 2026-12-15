import type { MeResponse } from '@molas/shared'
import { ChevronDown, LogOut } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { initials, shortName } from '@/lib/name'

interface UserMenuProps {
  me: MeResponse
  onSignOut: () => void
}

/** Avatar + nome curto no navbar; o dropdown mostra nome completo, e-mail, grupo e "Sair". */
export function UserMenu({ me, onSignOut }: UserMenuProps) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className="group hover:bg-neutral-100 focus-visible:ring-ring/50 flex items-center gap-2 rounded-full py-1 pr-2 pl-1 outline-none focus-visible:ring-[3px]">
        <span
          className="bg-primary text-primary-foreground grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold"
          aria-hidden="true"
        >
          {initials(me.user.name)}
        </span>
        <span className="hidden max-w-40 truncate text-sm font-medium sm:inline">{shortName(me.user.name)}</span>
        <ChevronDown
          className="text-muted-foreground size-4 transition-transform duration-200 ease-out group-data-[state=open]:rotate-180"
          aria-hidden="true"
        />
        <span className="sr-only">Menu do usuário</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-56 ease-out data-[state=closed]:duration-150 data-[state=open]:duration-200"
      >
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
  )
}
