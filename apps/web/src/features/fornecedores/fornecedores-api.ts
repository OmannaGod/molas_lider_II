import {
  type CreateFornecedorInput,
  type Fornecedor,
  type ListFornecedoresQuery,
  type UpdateFornecedorInput,
  fornecedorListResponseSchema,
  fornecedorSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const fornecedoresKeys = {
  all: ['fornecedores'] as const,
  list: (query: ListFornecedoresQuery) => ['fornecedores', 'list', query] as const,
}

/** GET /api/fornecedores (busca em razão social, fantasia e CNPJ; filtro cidade). */
export const fornecedoresListQuery = (query: ListFornecedoresQuery) =>
  queryOptions({
    queryKey: fornecedoresKeys.list(query),
    queryFn: async () => fornecedorListResponseSchema.parse((await api.get('/api/fornecedores', { params: query })).data),
    placeholderData: keepPreviousData,
  })

export function useFornecedorMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: fornecedoresKeys.all })
  const create = useMutation({
    mutationFn: async (input: CreateFornecedorInput): Promise<Fornecedor> => fornecedorSchema.parse((await api.post('/api/fornecedores', input)).data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateFornecedorInput }): Promise<Fornecedor> =>
      fornecedorSchema.parse((await api.patch(`/api/fornecedores/${id}`, input)).data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/fornecedores/${id}`)
    },
    onSuccess: invalidate,
  })
  return { create, update, remove }
}
