import { type Colaborador, PERMISSIONS } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { FileText, Pencil, Power, PowerOff } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CreateButton, DataPagination, DataTable, FilterChips, FilterSheet, PageHeader, PageLayout, RowActions, SearchInput } from '@/components/data'
import { Select } from '@/components/form'
import { Badge } from '@/components/ui/badge'
import { usePermission } from '@/features/auth/use-permission'
import { DocumentosDialog } from '@/features/documentos/documentos-dialog'
import { useClampPage } from '@/hooks/use-clamp-page'
import { getErrorMessage } from '@/lib/api'
import { formatIsoDateBR } from '@/lib/date'
import { formatCpf, formatPhone } from '@/lib/masks'
import { ColaboradorFormDialog } from './colaborador-form-dialog'
import type { ColaboradorSearch } from './colaborador-search'
import { colaboradoresListQuery, useColaboradorMutations } from './colaboradores-api'

/** Padrão da API para colaboradores. */
const PAGE_SIZE = 15

const STATUS_OPTIONS = [
  { value: 'true', label: 'Ativos' },
  { value: 'false', label: 'Inativos' },
]

interface StatusDraft {
  ativo: string
}

type DialogState = { type: 'create' } | { type: 'edit'; colaborador: Colaborador } | { type: 'documentos'; colaborador: Colaborador } | null

interface ColaboradoresPageProps {
  search: ColaboradorSearch
  onSearchChange: (patch: Partial<ColaboradorSearch>) => void
}

function StatusBadge({ ativo }: { ativo: boolean }) {
  return ativo ? (
    <Badge variant="outline" className="border-success/40 text-success">
      Ativo
    </Badge>
  ) : (
    <Badge variant="outline" className="text-muted-foreground">
      Inativo
    </Badge>
  )
}

/** Cadastro de colaboradores: busca, filtro de status, lista paginada, modal de cadastro e documentos. Sem exclusão (inativa). */
export function ColaboradoresPage({ search, onSearchChange }: ColaboradoresPageProps) {
  const { page = 1, search: text, ativo } = search
  const canCreate = usePermission(PERMISSIONS.COLABORADORES_CRIAR)
  const canEdit = usePermission(PERMISSIONS.COLABORADORES_EDITAR)
  const canDelete = usePermission(PERMISSIONS.COLABORADORES_EXCLUIR)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)

  const list = useQuery(colaboradoresListQuery({ page, pageSize: PAGE_SIZE, search: text, ativo }))
  const { create, update } = useColaboradorMutations()

  const goToPage = useCallback((p: number) => onSearchChange({ page: p > 1 ? p : undefined }), [onSearchChange])
  useClampPage(list.data?.meta, page, goToPage)

  const toggleActive = useCallback(
    async (c: Colaborador) => {
      try {
        await update.mutateAsync({ id: c.id, input: { ativo: !c.ativo } })
        toast.success(c.ativo ? `“${c.nomeCompleto}” inativado.` : `“${c.nomeCompleto}” ativado.`)
      } catch (err) {
        toast.error(getErrorMessage(err))
      }
    },
    [update],
  )

  const actionsFor = useCallback(
    (c: Colaborador) => (
      <RowActions
        label={`Ações de ${c.nomeCompleto}`}
        actions={[
          { label: 'Documentos', icon: FileText, onSelect: () => setDialog({ type: 'documentos', colaborador: c }) },
          ...(canEdit
            ? [
                { label: 'Editar', icon: Pencil, onSelect: () => setDialog({ type: 'edit', colaborador: c }) },
                { label: c.ativo ? 'Inativar' : 'Ativar', icon: c.ativo ? PowerOff : Power, onSelect: () => void toggleActive(c) },
              ]
            : []),
        ]}
      />
    ),
    [canEdit, toggleActive],
  )

  const columns = useMemo<ColumnDef<Colaborador>[]>(
    () => [
      { accessorKey: 'nomeCompleto', header: 'Nome', cell: ({ getValue }) => <span className="font-medium">{getValue<string>()}</span> },
      {
        accessorKey: 'cpf',
        header: 'CPF',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ getValue }) => <span className="font-mono text-sm tabular-nums">{getValue<string | null>() ? formatCpf(getValue<string>()) : '—'}</span>,
      },
      {
        accessorKey: 'celular',
        header: 'Celular',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ getValue }) => <span className="tabular-nums">{getValue<string | null>() ? formatPhone(getValue<string>()) : '—'}</span>,
      },
      {
        accessorKey: 'email',
        header: 'E-mail',
        cell: ({ getValue }) => <span className="text-muted-foreground block max-w-52 truncate">{getValue<string | null>() || '—'}</span>,
      },
      {
        accessorKey: 'dataNascimento',
        header: 'Nascimento',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ getValue }) => <span className="tabular-nums">{getValue<string | null>() ? formatIsoDateBR(getValue<string>()) : '—'}</span>,
      },
      { accessorKey: 'bairro', header: 'Bairro', cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string | null>() || '—'}</span> },
      { accessorKey: 'ativo', header: 'Status', meta: { className: 'w-24' }, cell: ({ getValue }) => <StatusBadge ativo={getValue<boolean>()} /> },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => actionsFor(row.original),
      },
    ],
    [actionsFor],
  )

  const statusLabel = STATUS_OPTIONS.find((o) => o.value === ativo)?.label
  const chips = statusLabel ? [{ key: 'ativo', label: `Status: ${statusLabel}`, onRemove: () => onSearchChange({ ativo: undefined, page: undefined }) }] : []
  const filtered = !!(text || ativo)

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          title="Colaboradores"
          actions={
            <>
              <FilterSheet<StatusDraft>
                values={{ ativo: ativo ?? '' }}
                emptyValues={{ ativo: '' }}
                activeCount={ativo ? 1 : 0}
                onApply={(v) => onSearchChange({ ativo: (v.ativo || undefined) as ColaboradorSearch['ativo'], page: undefined })}
              >
                <Select<StatusDraft> name="ativo" label="Status" options={STATUS_OPTIONS} clearable placeholder="Todos" />
              </FilterSheet>
              {canCreate && <CreateButton label="Novo colaborador" onClick={() => setDialog({ type: 'create' })} />}
            </>
          }
        />
      }
      toolbar={
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput
            value={text ?? ''}
            placeholder="Buscar por nome, CPF, RG ou celular"
            className="sm:max-w-sm sm:flex-1"
            onSearch={(v) => onSearchChange({ search: v || undefined, page: undefined })}
          />
          <FilterChips chips={chips} />
        </div>
      }
      footer={list.data && <DataPagination page={page} pageSize={PAGE_SIZE} total={list.data.meta.total} onPageChange={goToPage} />}
    >
      <DataTable
        columns={columns}
        data={list.data?.data}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => list.refetch()}
        getRowId={(c) => c.id}
        renderCard={(c) => (
          <div className="flex items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{c.nomeCompleto}</span>
                {!c.ativo && <StatusBadge ativo={false} />}
              </div>
              {c.email && <span className="text-muted-foreground truncate text-sm">{c.email}</span>}
              <span className="text-muted-foreground text-xs tabular-nums">
                {[c.cpf && formatCpf(c.cpf), c.celular && formatPhone(c.celular), c.bairro].filter(Boolean).join(' · ') || '—'}
              </span>
            </div>
            <div className="-mt-1 -mr-1">{actionsFor(c)}</div>
          </div>
        )}
        emptyText={filtered ? 'Nenhum colaborador encontrado com esses filtros.' : 'Nenhum colaborador cadastrado.'}
      />

      <ColaboradorFormDialog
        open={dialog?.type === 'create' || dialog?.type === 'edit'}
        onOpenChange={close}
        colaborador={dialog?.type === 'edit' ? dialog.colaborador : undefined}
        onSubmit={async (input) => {
          if (dialog?.type === 'edit') {
            await update.mutateAsync({ id: dialog.colaborador.id, input })
            toast.success('Colaborador atualizado.')
          } else {
            await create.mutateAsync(input)
            toast.success('Colaborador cadastrado.')
          }
        }}
      />
      {dialog?.type === 'documentos' && (
        <DocumentosDialog
          open
          onOpenChange={close}
          escopo="colaboradores"
          dono={{ id: dialog.colaborador.id, nome: dialog.colaborador.nomeCompleto }}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}
    </PageLayout>
  )
}
