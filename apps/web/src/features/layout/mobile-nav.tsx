import type { MeResponse } from '@molas/shared'
import { Link, useRouterState } from '@tanstack/react-router'
import { LogOut, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EMPRESA } from '@/config/empresa'
import { cn } from '@/lib/utils'
import { type NavLink, filterNav, isGroupItem, isLinkActive } from './nav'
import { SidebarBrand } from './sidebar-brand'
import { UserAvatar } from './user-avatar'

interface MobileHeaderProps {
  me: MeResponse
  onSignOut: () => void
}

const PANEL_ID = 'mobile-nav'

/**
 * Navbar superior do mobile (< md): logo, iniciais e hambúrguer.
 * O hambúrguer abre um painel que desce do topo com o mesmo menu do sidebar (filterNav).
 */
export function MobileHeader({ me, onSignOut }: MobileHeaderProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [open, setOpen] = useState(false)
  const [prevPath, setPrevPath] = useState(pathname)
  const close = () => setOpen(false)

  // Mudou de rota (link, voltar do navegador): fecha o painel.
  if (pathname !== prevPath) {
    setPrevPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className="md:hidden">
      <header className="bg-sidebar text-sidebar-foreground border-sidebar-border relative z-50 flex h-14 shrink-0 items-center gap-2 border-b px-2">
        <Link
          to="/"
          aria-label={`${EMPRESA.nome} — início`}
          className="focus-visible:ring-sidebar-ring flex min-w-0 flex-1 items-center rounded-md pl-1 outline-none focus-visible:ring-2"
        >
          <SidebarBrand />
        </Link>
        <span title={`${me.user.name} — ${me.user.email}`}>
          <UserAvatar me={me} className="[&_[data-slot=avatar-fallback]]:text-[12px]" />
        </span>
          <button
            type="button"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            aria-controls={PANEL_ID}
            onClick={() => setOpen((o) => !o)}
            className="focus-visible:ring-sidebar-ring grid size-11 shrink-0 place-items-center rounded-md text-neutral-500 outline-none hover:bg-neutral-100 hover:text-neutral-700 focus-visible:ring-2"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
      </header>

      {open && (
        <>
          <div
            data-testid="mobile-nav-overlay"
            aria-hidden="true"
            onClick={close}
            className="animate-in fade-in-0 fixed inset-x-0 top-14 bottom-0 z-40 bg-black/40 duration-300"
          />
          <nav
            id={PANEL_ID}
            role="dialog"
            aria-label="Menu"
            className="bg-sidebar text-sidebar-foreground border-sidebar-border animate-in slide-in-from-top-4 fade-in-0 fixed inset-x-0 top-14 z-50 flex max-h-[calc(100dvh-3.5rem)] flex-col border-b shadow-lg duration-300 ease-out"
          >
            {/* Só a navegação rola; o rodapé do usuário (Sair) fica fixo no fim do painel. */}
            <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4">
              <MobileNavLinks me={me} pathname={pathname} onNavigate={close} />
            </div>
            <div className="border-sidebar-border flex shrink-0 items-center gap-3 border-t px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
              <UserAvatar me={me} className="size-7" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] leading-tight font-medium text-neutral-700">{me.user.name}</p>
                <p className="truncate text-[11px] leading-tight text-neutral-400">{me.user.email}</p>
              </div>
              <button
                type="button"
                aria-label="Sair"
                title="Sair"
                onClick={() => {
                  close()
                  onSignOut()
                }}
                className="focus-visible:ring-sidebar-ring grid size-11 shrink-0 place-items-center rounded-md text-neutral-400 outline-none hover:bg-neutral-100 hover:text-neutral-600 focus-visible:ring-2"
              >
                <LogOut className="size-4" aria-hidden="true" />
              </button>
            </div>
          </nav>
        </>
      )}
    </div>
  )
}

function MobileNavLinks({ me, pathname, onNavigate }: { me: MeResponse; pathname: string; onNavigate: () => void }) {
  const sections = filterNav(me)
  if (sections.length === 0) {
    return <p className="px-2 text-xs text-neutral-400">Nenhum módulo liberado para o seu perfil.</p>
  }
  const link = (item: NavLink, nested = false) => {
    const active = isLinkActive(item.to, pathname)
    return (
      <li key={item.to}>
        <Link
          to={item.to}
          onClick={onNavigate}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex min-h-11 items-center gap-2.5 rounded-md py-[7px] pr-3 pl-3.5 text-[13px] font-medium outline-none transition-colors duration-150',
            'focus-visible:ring-sidebar-ring focus-visible:ring-2',
            nested && 'pl-6.5 font-normal',
            active ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'hover:text-primary text-neutral-700 hover:bg-neutral-50',
          )}
        >
          {!nested && item.icon && <item.icon className="size-4 shrink-0" aria-hidden="true" />}
          {item.label}
        </Link>
      </li>
    )
  }
  return (
    <div className="space-y-5">
      {sections.map((section, i) => (
        <section key={section.title ?? `s${i}`} aria-label={section.title}>
          {section.title && (
            <h2 className="mb-1 px-2 text-[10px] font-semibold tracking-widest text-neutral-300 uppercase">{section.title}</h2>
          )}
          <ul className="space-y-0.5">
            {section.items.map((item) =>
              isGroupItem(item) ? (
                <li key={item.label}>
                  <span className="flex min-h-11 items-center gap-2.5 py-[7px] pr-3 pl-3.5 text-[13px] font-medium text-neutral-700">
                    <item.icon className="size-4 shrink-0" aria-hidden="true" />
                    {item.label}
                  </span>
                  <ul className="mt-0.5 space-y-0.5">{item.children.map((c) => link(c, true))}</ul>
                </li>
              ) : (
                link(item)
              ),
            )}
          </ul>
        </section>
      ))}
    </div>
  )
}
