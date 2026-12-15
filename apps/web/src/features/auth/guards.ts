import type { MeResponse, PermissionKey } from '@molas/shared'
import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { HttpError } from '@/lib/api'
import { meQueryKey, meQueryOptions } from './me'
import { hasPermission, isAdmin } from './permissions'

const isUnauthorized = (err: unknown) => err instanceof HttpError && err.status === 401

/** Só aceita caminhos internos (evita open redirect) e nunca volta para /login. */
export function safeRedirect(target: string | undefined): string {
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/login')) return '/'
  return target
}

/** beforeLoad de rotas autenticadas: sem sessão → /login?redirect=<destino>. */
export async function requireAuth(queryClient: QueryClient, href: string): Promise<MeResponse> {
  try {
    return await queryClient.ensureQueryData(meQueryOptions)
  } catch (err) {
    if (isUnauthorized(err)) throw redirect({ to: '/login', search: { redirect: href } })
    throw err
  }
}

/** beforeLoad de rotas com permissão (após requireAuth): sem permissão → /403. Lista = basta uma. */
export function requirePermission(queryClient: QueryClient, permission: PermissionKey | PermissionKey[]): void {
  const me = queryClient.getQueryData<MeResponse>(meQueryKey)
  const keys = Array.isArray(permission) ? permission : [permission]
  if (!keys.some((key) => hasPermission(me, key))) throw redirect({ to: '/403' })
}

/** beforeLoad de rotas só do grupo Administrador (após requireAuth): fora dele → /403. */
export function requireAdmin(queryClient: QueryClient): void {
  if (!isAdmin(queryClient.getQueryData<MeResponse>(meQueryKey))) throw redirect({ to: '/403' })
}

/** beforeLoad do /login: já logado → destino (ou início). */
export async function redirectIfAuthenticated(queryClient: QueryClient, target?: string): Promise<void> {
  try {
    await queryClient.ensureQueryData(meQueryOptions)
  } catch (err) {
    if (isUnauthorized(err)) return
    return // API fora do ar: deixa a tela de login aparecer (o envio mostrará o erro)
  }
  throw redirect({ href: safeRedirect(target) })
}
