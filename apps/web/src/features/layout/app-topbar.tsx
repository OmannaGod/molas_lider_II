import type { MeResponse } from '@molas/shared'
import { Link, useRouterState } from '@tanstack/react-router'
import { Fragment } from 'react'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { usePageCrumb } from '@/lib/page-crumb'
import { navTrail } from './nav'
import { SidebarToggle } from './sidebar-toggle'
import { UserMenu } from './user-menu'

interface AppTopbarProps {
  me: MeResponse
  onSignOut: () => void
}

/**
 * Topbar do desktop (md+), no topo do conteúdo: toggle do sidebar + breadcrumb à esquerda,
 * ações à direita (por enquanto o menu do usuário). h-14 com borda inferior, na mesma linha do header do sidebar.
 */
export function AppTopbar({ me, onSignOut }: AppTopbarProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const pageCrumb = usePageCrumb()
  const nav = navTrail(pathname)
  const trail = pageCrumb && nav.length > 0 ? [...nav, { label: pageCrumb }] : nav

  return (
    <header className="bg-card border-sidebar-border hidden h-14 shrink-0 items-center justify-between gap-2 border-b px-4 md:flex">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarToggle className="-ml-1" />
        {trail.length > 0 && <NavBreadcrumb trail={trail} />}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <UserMenu me={me} onSignOut={onSignOut} />
      </div>
    </header>
  )
}

/** "SEÇÃO / Item": seção em caixa alta e cinza, separador "/", tela atual em destaque. */
function NavBreadcrumb({ trail }: { trail: ReturnType<typeof navTrail> }) {
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-2">
        {trail.map((crumb, i) => {
          const last = i === trail.length - 1
          const isSection = i === 0 && !crumb.to && trail.length > 1
          return (
            <Fragment key={`${i}-${crumb.label}`}>
              {i > 0 && <BreadcrumbSeparator className="text-neutral-300">/</BreadcrumbSeparator>}
              <BreadcrumbItem className="min-w-0">
                {last ? (
                  <BreadcrumbPage className="truncate font-medium text-neutral-800">{crumb.label}</BreadcrumbPage>
                ) : crumb.to ? (
                  <BreadcrumbLink asChild>
                    <Link to={crumb.to}>{crumb.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span className={isSection ? 'text-xs font-semibold tracking-widest text-neutral-400 uppercase' : undefined}>
                    {crumb.label}
                  </span>
                )}
              </BreadcrumbItem>
            </Fragment>
          )
        })}
      </BreadcrumbList>
    </Breadcrumb>
  )
}
