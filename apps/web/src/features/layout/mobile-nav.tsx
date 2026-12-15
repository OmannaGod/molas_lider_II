import type { MeResponse } from '@molas/shared'
import { Link } from '@tanstack/react-router'
import { SidebarBrand } from './sidebar-brand'
import { EMPRESA } from '@/config/empresa'
import { SidebarToggle } from './sidebar-toggle'
import { UserAvatar } from './user-avatar'

/**
 * Topbar do mobile (< md), como no postomolas: logo | avatar | menu.
 * O botão de menu abre o Sidebar do shadcn, que no mobile é um Sheet.
 */
export function MobileHeader({ me }: { me: MeResponse }) {
  return (
    <header className="bg-card sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-neutral-100 px-2 md:hidden">
      <Link
        to="/"
        aria-label={`${EMPRESA.nome} — início`}
        className="focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center rounded-md pl-1 outline-none focus-visible:ring-2"
      >
        <SidebarBrand />
      </Link>
      <span title={`${me.user.name} — ${me.user.email}`}>
        <UserAvatar me={me} />
      </span>
      <SidebarToggle className="size-11 [&_svg:not([class*='size-'])]:size-5" />
    </header>
  )
}
