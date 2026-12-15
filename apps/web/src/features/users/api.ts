import {
  type CreateUserInput,
  type ListUsersQuery,
  type SetUserPasswordInput,
  type UpdateUserInput,
  type User,
  userListResponseSchema,
  userSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { meQueryKey } from '@/features/auth/me'
import { api } from '@/lib/api'
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination'

export const usersKeys = {
  all: ['users'] as const,
  list: (query: ListUsersQuery) => ['users', 'list', query] as const,
}

export const usersListQuery = (query: ListUsersQuery) =>
  queryOptions({
    queryKey: usersKeys.list(query),
    queryFn: async () => {
      const { data } = await api.get('/api/users', { params: { pageSize: DEFAULT_PAGE_SIZE, ...query } })
      return userListResponseSchema.parse(data)
    },
    placeholderData: keepPreviousData,
  })

/** Mutations de usuário: invalidam usuários, grupos (contagem) e o /me (caso seja o próprio). */
export function useUserMutations() {
  const queryClient = useQueryClient()
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: usersKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['groups'] }),
      queryClient.invalidateQueries({ queryKey: meQueryKey }),
    ])

  const create = useMutation({
    mutationFn: async (input: CreateUserInput): Promise<User> => userSchema.parse((await api.post('/api/users', input)).data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateUserInput }): Promise<User> =>
      userSchema.parse((await api.patch(`/api/users/${id}`, input)).data),
    onSuccess: invalidate,
  })
  const setPassword = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: SetUserPasswordInput }) => {
      await api.patch(`/api/users/${id}/password`, input)
    },
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/users/${id}`)
    },
    onSuccess: invalidate,
  })
  return { create, update, setPassword, remove }
}
