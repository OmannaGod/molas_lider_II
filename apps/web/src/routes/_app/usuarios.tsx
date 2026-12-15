import { type User, PERMISSIONS } from '@molas/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { KeyRound, Pencil, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog, CreateButton, DataPagination, DataTable, FilterChips, FilterSheet, PageHeader, PageLayout, RowActions, SearchInput } from '@/components/data'
import { Select } from '@/components/form'
import { Badge } from '@/components/ui/badge'
import { requireAdmin, requirePermission } from '@/features/auth/guards'
import { useMe } from '@/features/auth/use-permission'
import { allGroupsQuery } from '@/features/groups/api'
import { assignableGroups, userActions } from '@/features/users/access'
import { usersListQuery, useUserMutations } from '@/features/users/api'
import { PasswordDialog } from '@/features/users/password-dialog'
import { UserFormDialog } from '@/features/users/user-form-dialog'
import { useClampPage } from '@/hooks/use-clamp-page'
import { listSearchSchema } from '@/lib/list-search'
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/usuarios')({
  validateSearch: listSearchSchema.extend({ groupId: z.string().min(1).optional().catch(undefined) }),
  beforeLoad: ({ context }) => {
    requireAdmin(context.queryClient)
    requirePermission(context.queryClient, PERMISSIONS.USUARIOS_VER)
  },
  head: headTitle('Usuários'),
  component: UsersPage,
})

interface GroupFilterDraft {
  groupId: string
}

type DialogState =
  | { type: 'create' }
  | { type: 'edit'; user: User }
  | { type: 'password'; user: User }
  | { type: 'delete'; user: User }
  | null

function UsersPage() {
  const { page = 1, search, groupId } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: me } = useMe()
  const meId = me?.user.id
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)

  const list = useQuery(usersListQuery({ page, pageSize: DEFAULT_PAGE_SIZE, search, groupId }))
  const groups = useQuery(allGroupsQuery)
  const groupFilterOptions = useMemo(() => (groups.data ?? []).map((g) => ({ value: g.id, label: g.name })), [groups.data])
  const groupFormOptions = useMemo(() => assignableGroups(groups.data ?? [], me), [groups.data, me])
  const { create, update, setPassword, remove } = useUserMutations()

  const goToPage = useCallback(
    (p: number) => navigate({ search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }), replace: true }),
    [navigate],
  )
  useClampPage(list.data?.meta, page, goToPage)

  const actionsFor = useCallback(
    (user: User) => {
      const can = userActions(user, me)
      const isSelf = user.id === meId
      // Não-admin não vê ações sobre administradores (a API devolveria 403).
      if (!can.edit && !can.password) return null
      return (
        <RowActions
          label={`Ações de ${user.name}`}
          actions={[
            { label: 'Editar', icon: Pencil, onSelect: () => setDialog({ type: 'edit', user }) },
            { label: 'Trocar senha', icon: KeyRound, onSelect: () => setDialog({ type: 'password', user }) },
            {
              label: 'Excluir',
              icon: Trash2,
              destructive: true,
              disabled: !can.delete,
              disabledReason: isSelf ? 'Você não pode excluir a si mesmo' : undefined,
              onSelect: () => setDialog({ type: 'delete', user }),
            },
          ]}
        />
      )
    },
    [me, meId],
  )

  const columns = useMemo<ColumnDef<User>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Nome',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.id === meId && <span className="text-muted-foreground text-xs">(você)</span>}
            {!row.original.active && <Badge variant="outline">Inativo</Badge>}
          </div>
        ),
      },
      { accessorKey: 'email', header: 'E-mail', cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string>()}</span> },
      {
        id: 'group',
        header: 'Grupo',
        cell: ({ row }) =>
          row.original.group ? (
            <Badge variant={row.original.group.isSystem ? 'default' : 'secondary'}>{row.original.group.name}</Badge>
          ) : (
            <span className="text-muted-foreground text-xs">Sem grupo</span>
          ),
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => actionsFor(row.original),
      },
    ],
    [meId, actionsFor],
  )

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          eyebrow="Administração"
          title="Usuários"
          actions={
            <>
              <FilterSheet<GroupFilterDraft>
                values={{ groupId: groupId ?? '' }}
                emptyValues={{ groupId: '' }}
                activeCount={groupId ? 1 : 0}
                onApply={(v) => navigate({ search: (prev) => ({ ...prev, groupId: v.groupId || undefined, page: undefined }) })}
              >
                <Select<GroupFilterDraft> name="groupId" label="Grupo" options={groupFilterOptions} clearable placeholder="Todos os grupos" />
              </FilterSheet>
              <CreateButton label="Novo usuário" onClick={() => setDialog({ type: 'create' })} />
            </>
          }
        />
      }
      footer={
        list.data && (
          <DataPagination page={page} pageSize={DEFAULT_PAGE_SIZE} total={list.data.meta.total} onPageChange={(p) => goToPage(p)} />
        )
      }
      toolbar={
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput
            value={search ?? ''}
            placeholder="Buscar por nome ou e-mail"
            className="sm:max-w-sm sm:flex-1"
            onSearch={(v) => navigate({ search: (prev) => ({ ...prev, search: v || undefined, page: undefined }), replace: true })}
          />
          <FilterChips
            chips={
              groupId
                ? [
                    {
                      key: 'groupId',
                      label: `Grupo: ${groupFilterOptions.find((g) => g.value === groupId)?.label ?? '…'}`,
                      onRemove: () => navigate({ search: (prev) => ({ ...prev, groupId: undefined, page: undefined }) }),
                    },
                  ]
                : []
            }
          />
        </div>
      }
    >
      <DataTable
        columns={columns}
        data={list.data?.data}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(u) => u.id}
        renderCard={(u) => (
          <div className="flex items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-1">
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="truncate font-medium">{u.name}</span>
                {u.id === meId && <span className="text-muted-foreground text-xs">(você)</span>}
                {!u.active && <Badge variant="outline">Inativo</Badge>}
              </div>
              <span className="text-muted-foreground truncate text-sm">{u.email}</span>
              <div>
                {u.group ? (
                  <Badge variant={u.group.isSystem ? 'default' : 'secondary'}>{u.group.name}</Badge>
                ) : (
                  <span className="text-muted-foreground text-xs">Sem grupo</span>
                )}
              </div>
            </div>
            <div className="-mt-1 -mr-1">{actionsFor(u)}</div>
          </div>
        )}
        emptyText={search || groupId ? 'Nenhum usuário encontrado com esses filtros.' : 'Nenhum usuário cadastrado.'}
      />

      <UserFormDialog
        open={dialog?.type === 'create' || dialog?.type === 'edit'}
        onOpenChange={close}
        user={dialog?.type === 'edit' ? dialog.user : undefined}
        groupOptions={groupFormOptions}
        onSubmit={async (values) => {
          if (dialog?.type === 'edit') {
            await update.mutateAsync({ id: dialog.user.id, input: values })
            toast.success('Usuário atualizado.')
          } else {
            await create.mutateAsync(values as Parameters<typeof create.mutateAsync>[0])
            toast.success('Usuário criado.')
          }
        }}
      />
      <PasswordDialog
        open={dialog?.type === 'password'}
        onOpenChange={close}
        userName={dialog?.type === 'password' ? dialog.user.name : ''}
        onSubmit={async (input) => {
          if (dialog?.type !== 'password') return
          await setPassword.mutateAsync({ id: dialog.user.id, input })
          if (dialog.user.id === meId) {
            // Trocar a própria senha encerra a sessão atual (regra da API).
            toast.success('Senha alterada. Entre novamente com a nova senha.')
            queryClient.clear()
            await navigate({ to: '/login', replace: true })
            return
          }
          toast.success('Senha alterada.')
        }}
      />
      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onOpenChange={close}
        title="Excluir usuário?"
        description={
          dialog?.type === 'delete' && (
            <>
              <strong>{dialog.user.name}</strong> perderá o acesso imediatamente. Esta ação não pode ser desfeita.
            </>
          )
        }
        confirmLabel="Excluir"
        onConfirm={async () => {
          if (dialog?.type !== 'delete') return
          await remove.mutateAsync(dialog.user.id)
          toast.success('Usuário excluído.')
        }}
      />
    </PageLayout>
  )
}
