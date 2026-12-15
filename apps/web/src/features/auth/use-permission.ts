import type { PermissionKey } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { meQueryOptions } from './me'
import { hasPermission } from './permissions'

/** Usuário logado (GET /api/me), já carregado pelo guard das rotas autenticadas. */
export function useMe() {
  return useQuery(meQueryOptions)
}

/** true se o usuário logado tem a permissão. */
export function usePermission(permission: PermissionKey): boolean {
  const { data } = useMe()
  return hasPermission(data, permission)
}
