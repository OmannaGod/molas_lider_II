import { type CreateGroupInput, type Group, PERMISSIONS } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { Pencil, ShieldCheck, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog, CreateButton, DataPagination, DataTable, PageLayout, PageHeader, RowActions, SearchInput } from '@/components/data'
import { Badge } from '@/components/ui/badge'
import { requireAdmin, requirePermission } from '@/features/auth/guards'
import { groupsListQuery, permissionCatalogQuery, useGroupMutations } from '@/features/groups/api'
import { GroupFormDialog } from '@/features/groups/group-form-dialog'
import { useClampPage } from '@/hooks/use-clamp-page'
import { listSearchSchema } from '@/lib/list-search'
import { DEFAULT_PAGE_SIZE } from '@/lib/pagination'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/grupos')({
  validateSearch: listSearchSchema,
  beforeLoad: ({ context }) => {
    requireAdmin(context.queryClient)
    requirePermission(context.queryClient, PERMISSIONS.GRUPOS_VER)
  },
  head: headTitle('Grupos'),
  component: GroupsPage,
})

type DialogState = { type: 'create' } | { type: 'edit'; group: Group } | { type: 'delete'; group: Group } | null

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function GroupsPage() {
  const { page = 1, search } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)
  const formOpen = dialog?.type === 'create' || dialog?.type === 'edit'

  const list = useQuery(groupsListQuery({ page, pageSize: DEFAULT_PAGE_SIZE, search }))
  const catalog = useQuery({ ...permissionCatalogQuery, enabled: formOpen })
  const { create, update, remove } = useGroupMutations()

  const goToPage = useCallback(
    (p: number) => navigate({ search: (prev) => ({ ...prev, page: p > 1 ? p : undefined }), replace: true }),
    [navigate],
  )
  useClampPage(list.data?.meta, page, goToPage)

  const columns = useMemo<ColumnDef<Group>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Nome',
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.isSystem && (
              <Badge variant="secondary" className="gap-1">
                <ShieldCheck className="size-3" aria-hidden="true" />
                Sistema
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'description',
        header: 'Descrição',
        meta: { className: 'max-w-xs' },
        cell: ({ getValue }) => (
          <span className="text-muted-foreground block truncate">{getValue<string | null>() || '—'}</span>
        ),
      },
      {
        accessorKey: 'permissions',
        header: 'Permissões',
        cell: ({ row }) => <span className="tabular-nums">{row.original.permissions.length}</span>,
      },
      {
        accessorKey: 'userCount',
        header: 'Usuários',
        cell: ({ row }) => <span className="tabular-nums">{row.original.userCount}</span>,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => <GroupActions group={row.original} onDialog={setDialog} />,
      },
    ],
    [],
  )

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          eyebrow="Administração"
          title="Grupos"
          actions={
            <CreateButton label="Novo grupo" onClick={() => setDialog({ type: 'create' })} />
          }
        />
      }
      toolbar={
        <SearchInput
          value={search ?? ''}
          placeholder="Buscar grupo por nome"
          className="sm:max-w-sm"
          onSearch={(v) => navigate({ search: (prev) => ({ ...prev, search: v || undefined, page: undefined }), replace: true })}
        />
      }
      footer={
        list.data && (
          <DataPagination page={page} pageSize={DEFAULT_PAGE_SIZE} total={list.data.meta.total} onPageChange={(p) => goToPage(p)} />
        )
      }
    >
      <DataTable
        columns={columns}
        data={list.data?.data}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(g) => g.id}
        renderCard={(g) => (
          <div className="flex items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="truncate font-medium">{g.name}</span>
                {g.isSystem && (
                  <Badge variant="secondary" className="gap-1">
                    <ShieldCheck className="size-3" aria-hidden="true" />
                    Sistema
                  </Badge>
                )}
              </div>
              {g.description && <p className="text-muted-foreground line-clamp-2 text-sm">{g.description}</p>}
              <p className="text-muted-foreground text-xs tabular-nums">
                {plural(g.permissions.length, 'permissão', 'permissões')} · {plural(g.userCount, 'usuário', 'usuários')}
              </p>
            </div>
            <div className="-mt-1 -mr-1">
              <GroupActions group={g} onDialog={setDialog} />
            </div>
          </div>
        )}
        emptyText={search ? 'Nenhum grupo encontrado.' : 'Nenhum grupo cadastrado.'}
      />

      <GroupFormDialog
        open={formOpen}
        onOpenChange={close}
        catalog={catalog.data}
        group={dialog?.type === 'edit' ? dialog.group : undefined}
        onSubmit={async (values) => {
          if (dialog?.type === 'edit') {
            await update.mutateAsync({ id: dialog.group.id, input: values })
            toast.success('Grupo atualizado.')
          } else {
            await create.mutateAsync(values as CreateGroupInput)
            toast.success('Grupo criado.')
          }
        }}
      />
      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onOpenChange={close}
        title="Excluir grupo?"
        description={
          dialog?.type === 'delete' &&
          (dialog.group.userCount > 0 ? (
            <>
              <strong>{dialog.group.name}</strong> tem {plural(dialog.group.userCount, 'usuário', 'usuários')}. Mova-os para outro
              grupo antes de excluir.
            </>
          ) : (
            <>
              O grupo <strong>{dialog.group.name}</strong> será excluído. Esta ação não pode ser desfeita.
            </>
          ))
        }
        confirmLabel="Excluir"
        onConfirm={async () => {
          if (dialog?.type !== 'delete') return
          await remove.mutateAsync(dialog.group.id)
          toast.success('Grupo excluído.')
        }}
      />
    </PageLayout>
  )
}

function GroupActions({ group, onDialog }: { group: Group; onDialog: (d: DialogState) => void }) {
  return (
    <RowActions
      label={`Ações de ${group.name}`}
      actions={[
        { label: 'Editar', icon: Pencil, onSelect: () => onDialog({ type: 'edit', group }) },
        {
          label: 'Excluir',
          icon: Trash2,
          destructive: true,
          disabled: group.isSystem,
          disabledReason: 'O grupo do sistema não pode ser excluído',
          onSelect: () => onDialog({ type: 'delete', group }),
        },
      ]}
    />
  )
}
