import type { MeResponse } from '@molas/shared'
import { hasPermission } from '@/features/auth/permissions'

const me = (permissions: string[]): MeResponse => ({
  user: { id: '1', name: 'Ana', email: 'ana@molas.com' },
  group: null,
  role: null,
  isAdmin: false,
  permissions,
})

describe('hasPermission', () => {
  it('true quando a permissão está na lista', () => expect(hasPermission(me(['usuarios.ver']), 'usuarios.ver')).toBe(true))
  it('false quando não está', () => expect(hasPermission(me(['clientes.ver']), 'usuarios.ver')).toBe(false))
  it('false sem usuário', () => expect(hasPermission(undefined, 'clientes.ver')).toBe(false))
})

