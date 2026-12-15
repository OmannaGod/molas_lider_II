import {
  type CreateGroupInput,
  type Group,
  type ListGroupsQuery,
  type UpdateGroupInput,
  groupListResponseSchema,
  groupSchema,
  permissionCatalogResponseSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { meQueryKey } from '@/features/auth/me'
import { api } from '@/lib/api'
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination'

export const groupsKeys = {
  all: ['groups'] as const,
  list: (query: ListGroupsQuery) => ['groups', 'list', query] as const,
  options: ['groups', 'options'] as const,
}

const fetchGroups = async (query: ListGroupsQuery) => {
  const { data } = await api.get('/api/groups', { params: { pageSize: DEFAULT_PAGE_SIZE, ...query } })
  return groupListResponseSchema.parse(data)
}

export const groupsListQuery = (query: ListGroupsQuery) =>
  queryOptions({ queryKey: groupsKeys.list(query), queryFn: () => fetchGroups(query), placeholderData: keepPreviousData })

/** Todos os grupos (até 100, máximo da API) para selects e filtros. */
export const allGroupsQuery = queryOptions({
  queryKey: groupsKeys.options,
  queryFn: async () => (await fetchGroups({ page: 1, pageSize: 100 })).data,
  staleTime: 60_000,
})

export const permissionCatalogQuery = queryOptions({
  queryKey: ['permissions', 'catalog'],
  queryFn: async () => permissionCatalogResponseSchema.parse((await api.get('/api/permissions')).data),
  staleTime: Infinity,
})

/** Mutations de grupo: invalidam grupos, usuários (nome do grupo) e o /me (permissões). */
export function useGroupMutations() {
  const queryClient = useQueryClient()
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: groupsKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['users'] }),
      queryClient.invalidateQueries({ queryKey: meQueryKey }),
    ])

  const create = useMutation({
    mutationFn: async (input: CreateGroupInput): Promise<Group> => groupSchema.parse((await api.post('/api/groups', input)).data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateGroupInput }): Promise<Group> =>
      groupSchema.parse((await api.patch(`/api/groups/${id}`, input)).data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/groups/${id}`)
    },
    onSuccess: invalidate,
  })
  return { create, update, remove }
}
