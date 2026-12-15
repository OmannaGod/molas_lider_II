import type { MeResponse, User } from '@molas/shared'
import { assignableGroups, userActions } from '@/features/users/access'

const adminGroup = { id: 'g-admin', name: 'Administrador', isSystem: true }
const waiters = { id: 'g-w', name: 'Garçons', isSystem: false }
const me = (group: typeof adminGroup | null, id = 'me'): MeResponse => ({
  user: { id, name: 'Eu', email: 'eu@jb.local' },
  group,
  role: null,
  isAdmin: !!group?.isSystem,
  permissions: ['users.manage'],
})
const user = (id: string, group: typeof adminGroup | null): User => ({
  id,
  name: id,
  email: `${id}@jb.local`,
  active: true,
  group,
  createdAt: '',
  updatedAt: '',
})

describe('userActions', () => {
  it('admin pode tudo em outros usuários, inclusive administradores', () => {
    expect(userActions(user('a2', adminGroup), me(adminGroup))).toEqual({ edit: true, password: true, delete: true })
  })
  it('admin não exclui a si mesmo', () => {
    expect(userActions(user('me', adminGroup), me(adminGroup)).delete).toBe(false)
  })
  it('não-admin não mexe em administradores', () => {
    expect(userActions(user('a1', adminGroup), me(waiters))).toEqual({ edit: false, password: false, delete: false })
  })
  it('não-admin gerencia usuários comuns', () => {
    expect(userActions(user('u1', waiters), me(waiters))).toEqual({ edit: true, password: true, delete: true })
  })
})

describe('assignableGroups', () => {
  const groups = [
    { id: 'g-admin', name: 'Administrador', isSystem: true },
    { id: 'g-w', name: 'Garçons', isSystem: false },
  ]
  it('admin vê todos os grupos', () => {
    expect(assignableGroups(groups, me(adminGroup)).map((o) => o.value)).toEqual(['g-admin', 'g-w'])
  })
  it('não-admin não pode atribuir o grupo de sistema', () => {
    expect(assignableGroups(groups, me(waiters)).map((o) => o.value)).toEqual(['g-w'])
  })
})
