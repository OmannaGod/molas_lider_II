import type { MeResponse, PermissionKey } from '@molas/shared'

export function hasPermission(me: MeResponse | undefined | null, permission: PermissionKey): boolean {
  return !!me?.permissions.includes(permission)
}

/** Usuário do grupo Administrador (campo `isAdmin` de /api/me). */
export function isAdmin(me: MeResponse | undefined | null): boolean {
  return !!me?.isAdmin
}
