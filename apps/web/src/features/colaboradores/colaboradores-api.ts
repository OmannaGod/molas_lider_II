import {
  type Colaborador,
  type CreateColaboradorInput,
  type ListColaboradoresQuery,
  type UpdateColaboradorInput,
  colaboradorListResponseSchema,
  colaboradorSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const colaboradoresKeys = {
  all: ['colaboradores'] as const,
  list: (query: ListColaboradoresQuery) => ['colaboradores', 'list', query] as const,
}

/** GET /api/colaboradores (busca em nome, CPF e celular; ativo opcional). */
export const colaboradoresListQuery = (query: ListColaboradoresQuery) =>
  queryOptions({
    queryKey: colaboradoresKeys.list(query),
    queryFn: async () => colaboradorListResponseSchema.parse((await api.get('/api/colaboradores', { params: query })).data),
    placeholderData: keepPreviousData,
  })

export function useColaboradorMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: colaboradoresKeys.all })
  const create = useMutation({
    mutationFn: async (input: CreateColaboradorInput): Promise<Colaborador> =>
      colaboradorSchema.parse((await api.post('/api/colaboradores', input)).data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateColaboradorInput }): Promise<Colaborador> =>
      colaboradorSchema.parse((await api.patch(`/api/colaboradores/${id}`, input)).data),
    onSuccess: invalidate,
  })
  return { create, update }
}
