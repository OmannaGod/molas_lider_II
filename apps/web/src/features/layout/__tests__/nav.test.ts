import type { MeResponse } from '@molas/shared'
import { House } from 'lucide-react'
import { type NavSection, containsActive, filterNav, homePath, isLinkActive, navSections, navTrail } from '@/features/layout/nav'

const ALL = ['ordens_servico.ver', 'cobrancas.ver', 'fornecedores.ver', 'clientes.ver', 'colaboradores.ver', 'usuarios.ver', 'grupos.ver']

const me = (permissions: string[], admin = false): MeResponse => ({
  user: { id: '1', name: 'Ana', email: 'ana@molas.com' },
  group: admin ? { id: 'g', name: 'Administrador', isSystem: true } : null,
  role: null,
  isAdmin: admin,
  permissions,
})

const labels = (sections: NavSection[]) =>
  sections.map((s) => `${s.title ?? '-'}: ${s.items.map((i) => ('children' in i ? `${i.label}[${i.children.map((c) => c.label).join(',')}]` : i.label)).join(',')}`)

describe('filterNav', () => {
  it('estrutura padrão para admin', () => {
    expect(labels(filterNav(me(ALL, true)))).toEqual([
      'Oficina: Ordens de Serviço,Cobranças',
      'Compras: Fornecedores',
      'Cadastros: Clientes,Colaboradores',
      'Administração: Usuários,Grupos',
    ])
  })

  it('Administração só para quem é do grupo Administrador, mesmo com a permissão', () => {
    expect(labels(filterNav(me(['clientes.ver', 'usuarios.ver', 'grupos.ver'])))).toEqual(['Cadastros: Clientes'])
    expect(labels(filterNav(me(['usuarios.ver'], true)))).toEqual(['Administração: Usuários'])
  })

  it('sem permissões não sobra nada; sem sessão também', () => {
    expect(filterNav(me([]))).toEqual([])
    expect(filterNav(undefined)).toEqual([])
  })

  it('item com subitens: filtra filhos e some quando não sobra nenhum', () => {
    const sections: NavSection[] = [
      {
        title: 'Teste',
        items: [
          {
            label: 'Grupo',
            icon: House,
            children: [
              { label: 'A', to: '/usuarios', permission: 'usuarios.ver' },
              { label: 'B', to: '/grupos', permission: 'grupos.ver' },
            ],
          },
        ],
      },
    ]
    expect(labels(filterNav(me(['usuarios.ver']), sections))).toEqual(['Teste: Grupo[A]'])
    expect(filterNav(me([]), sections)).toEqual([])
  })

  it('a lista padrão tem permissão em todo link', () => {
    const links = navSections.flatMap((s) => s.items.flatMap((i) => ('children' in i ? i.children : [i])))
    expect(links.filter((l) => !l.permission)).toEqual([])
  })
})

describe('homePath', () => {
  it('pós-login vai para Ordens de Serviço quando pode', () => {
    expect(homePath(me(ALL, true))).toBe('/ordens-servico')
  })
  it('senão, para a primeira tela permitida do menu', () => {
    expect(homePath(me(['colaboradores.ver', 'clientes.ver']))).toBe('/clientes')
    expect(homePath(me(['fornecedores.ver', 'clientes.ver']))).toBe('/fornecedores')
    expect(homePath(me(['grupos.ver'], true))).toBe('/grupos')
  })
  it('sem nenhuma tela permitida: null', () => {
    expect(homePath(me([]))).toBeNull()
    expect(homePath(undefined)).toBeNull()
  })
})

describe('rota ativa', () => {
  it('isLinkActive: início exato, demais por prefixo', () => {
    expect(isLinkActive('/', '/')).toBe(true)
    expect(isLinkActive('/', '/usuarios')).toBe(false)
    expect(isLinkActive('/usuarios', '/usuarios')).toBe(true)
    expect(isLinkActive('/usuarios', '/usuarios/x')).toBe(true)
    expect(isLinkActive('/grupos', '/usuarios')).toBe(false)
  })
  it('containsActive: item com filho ativo', () => {
    const item = { label: 'X', icon: House, children: [{ label: 'R', to: '/grupos' as const, permission: 'grupos.ver' as const }] }
    expect(containsActive(item, '/grupos')).toBe(true)
    expect(containsActive(item, '/')).toBe(false)
  })
})

describe('navTrail (breadcrumb)', () => {
  it('Seção / Item, com subrotas', () => {
    expect(navTrail('/clientes')).toEqual([{ label: 'Cadastros' }, { label: 'Clientes', to: '/clientes' }])
    expect(navTrail('/ordens-servico/12')).toEqual([{ label: 'Oficina' }, { label: 'Ordens de Serviço', to: '/ordens-servico' }])
  })
  it('Seção / Item / Subitem', () => {
    const sections: NavSection[] = [
      { title: 'Teste', items: [{ label: 'Grupo', icon: House, children: [{ label: 'B', to: '/grupos', permission: 'grupos.ver' }] }] },
    ]
    expect(navTrail('/grupos', sections)).toEqual([{ label: 'Teste' }, { label: 'Grupo' }, { label: 'B', to: '/grupos' }])
  })
  it('Fornecedores: Compras / Fornecedores', () => {
    expect(navTrail('/fornecedores')).toEqual([{ label: 'Compras' }, { label: 'Fornecedores', to: '/fornecedores' }])
  })
  it('rota fora do menu: vazio', () => {
    expect(navTrail('/403')).toEqual([])
  })
})
