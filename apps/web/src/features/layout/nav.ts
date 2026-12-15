import { type MeResponse, PERMISSIONS, type PermissionKey } from '@molas/shared'
import { ClipboardList, CreditCard, type LucideIcon, ShieldCheck, UserRound, Users, UsersRound } from 'lucide-react'
import { hasPermission, isAdmin } from '@/features/auth/permissions'

export type NavPath = '/ordens-servico' | '/cobrancas' | '/clientes' | '/colaboradores' | '/usuarios' | '/grupos'

/** Link final do menu (item ou subitem). */
export interface NavLink {
  label: string
  to: NavPath
  icon?: LucideIcon
  /** Lista = basta uma delas. Omitido = qualquer usuário logado. */
  permission?: PermissionKey | PermissionKey[]
}

/** Item com subitens: recolhível; aparece se o usuário puder ver ao menos um filho. */
export interface NavGroupItem {
  label: string
  icon: LucideIcon
  children: NavLink[]
}

export type NavItem = NavLink | NavGroupItem

/** Seção = título do grupo no menu (sem título para o topo). */
export interface NavSection {
  title?: string
  /** Só para quem é do grupo Administrador (além das permissões dos itens). */
  adminOnly?: boolean
  items: NavItem[]
}

export const isGroupItem = (item: NavItem): item is NavGroupItem => 'children' in item

/** Estrutura do menu: seção > item > subitem, com permissão em cada link. */
export const navSections: NavSection[] = [
  {
    title: 'Oficina',
    items: [
      { label: 'Ordens de Serviço', to: '/ordens-servico', icon: ClipboardList, permission: PERMISSIONS.ORDENS_SERVICO_VER },
      { label: 'Cobranças', to: '/cobrancas', icon: CreditCard, permission: PERMISSIONS.COBRANCAS_VER },
    ],
  },
  {
    title: 'Cadastros',
    items: [
      { label: 'Clientes', to: '/clientes', icon: UserRound, permission: PERMISSIONS.CLIENTES_VER },
      { label: 'Colaboradores', to: '/colaboradores', icon: UsersRound, permission: PERMISSIONS.COLABORADORES_VER },
    ],
  },
  {
    title: 'Administração',
    adminOnly: true,
    items: [
      { label: 'Usuários', to: '/usuarios', icon: Users, permission: PERMISSIONS.USUARIOS_VER },
      { label: 'Grupos', to: '/grupos', icon: ShieldCheck, permission: PERMISSIONS.GRUPOS_VER },
    ],
  },
]

const canSee = (me: MeResponse | undefined, p: NavLink['permission']) =>
  p === undefined ? !!me : (Array.isArray(p) ? p : [p]).some((key) => hasPermission(me, key))

/** Menu visível para o usuário: remove links sem permissão, itens sem filhos e seções vazias. */
export function filterNav(me: MeResponse | undefined, sections: NavSection[] = navSections): NavSection[] {
  return sections.flatMap((section) => {
    if (section.adminOnly && !isAdmin(me)) return []
    const items = section.items.flatMap((item): NavItem[] => {
      if (!isGroupItem(item)) return canSee(me, item.permission) ? [item] : []
      const children = item.children.filter((c) => canSee(me, c.permission))
      return children.length ? [{ ...item, children }] : []
    })
    return items.length ? [{ ...section, items }] : []
  })
}

/** Primeira tela do menu que o usuário pode abrir (destino do "/" e do pós-login). */
export function homePath(me: MeResponse | undefined, sections: NavSection[] = navSections): NavPath | null {
  for (const section of filterNav(me, sections)) {
    for (const item of section.items) {
      const link = isGroupItem(item) ? item.children[0] : item
      if (link) return link.to
    }
  }
  return null
}

/** "/" só ativo na raiz; demais por prefixo de segmento. */
export function isLinkActive(to: string, pathname: string): boolean {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}

export function containsActive(item: NavGroupItem, pathname: string): boolean {
  return item.children.some((c) => isLinkActive(c.to, pathname))
}
