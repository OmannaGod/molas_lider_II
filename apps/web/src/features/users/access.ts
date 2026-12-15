import type { MeResponse, User } from '@molas/shared'
import type { Option } from '@/components/form'
import { isAdmin } from '@/features/auth/permissions'

export interface UserActions {
  edit: boolean
  password: boolean
  delete: boolean
}

/**
 * O que o usuário logado pode fazer com uma linha da lista (espelha a regra da API):
 * só administradores mexem em administradores; ninguém exclui a si mesmo.
 */
export function userActions(target: User, me: MeResponse | undefined): UserActions {
  const canTouch = isAdmin(me) || !target.group?.isSystem
  return { edit: canTouch, password: canTouch, delete: canTouch && target.id !== me?.user.id }
}

/** Grupos que o usuário logado pode atribuir: não-admin não vê o grupo de sistema. */
export function assignableGroups(groups: { id: string; name: string; isSystem: boolean }[], me: MeResponse | undefined): Option[] {
  return groups.filter((g) => isAdmin(me) || !g.isSystem).map((g) => ({ value: g.id, label: g.name }))
}
