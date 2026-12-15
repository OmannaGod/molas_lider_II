import { type MeResponse, meResponseSchema } from '@molas/shared'
import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const meQueryKey = ['me'] as const

/** GET /api/me — usuário logado, papel e permissões. 401 quando não há sessão. */
export const meQueryOptions = queryOptions({
  queryKey: meQueryKey,
  queryFn: async (): Promise<MeResponse> => {
    const { data } = await api.get('/api/me', { skipAuthRedirect: true })
    return meResponseSchema.parse(data)
  },
  staleTime: 5 * 60_000,
})
