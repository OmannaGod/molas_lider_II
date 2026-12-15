import { type Fornecedor, PERMISSIONS } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Pencil, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  ConfirmDialog,
  CreateButton,
  DataPagination,
  DataTable,
  FilterChips,
  FilterSheet,
  PageHeader,
  PageLayout,
  RowActions,
  SearchInput,
} from '@/components/data'
import { TextInput } from '@/components/form'
import { usePermission } from '@/features/auth/use-permission'
import { useClampPage } from '@/hooks/use-clamp-page'
import { formatCnpj, formatPhone } from '@/lib/masks'
import { FornecedorFormDialog } from './fornecedor-form-dialog'
import type { FornecedorSearch } from './fornecedor-search'
import { fornecedoresListQuery, useFornecedorMutations } from './fornecedores-api'

/** Padrão da API para fornecedores. */
const PAGE_SIZE = 15

interface FilterDraft {
  cidade: string
}

type DialogState = { type: 'create' } | { type: 'edit'; fornecedor: Fornecedor } | { type: 'delete'; fornecedor: Fornecedor } | null

interface FornecedoresPageProps {
  search: FornecedorSearch
  onSearchChange: (patch: Partial<FornecedorSearch>) => void
}

const muted = (v: string | null) => <span className="text-muted-foreground">{v || '—'}</span>

/** Cadastro de fornecedores (Compras): busca, filtro de cidade, lista paginada e modal de cadastro com consulta de CNPJ/CEP. */
export function FornecedoresPage({ search, onSearchChange }: FornecedoresPageProps) {
  const { page = 1, search: text, cidade } = search
  const canCreate = usePermission(PERMISSIONS.FORNECEDORES_CRIAR)
  const canEdit = usePermission(PERMISSIONS.FORNECEDORES_EDITAR)
  const canDelete = usePermission(PERMISSIONS.FORNECEDORES_EXCLUIR)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)

  const list = useQuery(fornecedoresListQuery({ page, pageSize: PAGE_SIZE, search: text, cidade }))
  const { create, update, remove } = useFornecedorMutations()

  const goToPage = useCallback((p: number) => onSearchChange({ page: p > 1 ? p : undefined }), [onSearchChange])
  useClampPage(list.data?.meta, page, goToPage)

  const actionsFor = useCallback(
    (f: Fornecedor) =>
      canEdit || canDelete ? (
        <RowActions
          label={`Ações de ${f.razaoSocial}`}
          actions={[
            ...(canEdit ? [{ label: 'Editar', icon: Pencil, onSelect: () => setDialog({ type: 'edit', fornecedor: f }) }] : []),
            ...(canDelete ? [{ label: 'Excluir', icon: Trash2, destructive: true, onSelect: () => setDialog({ type: 'delete', fornecedor: f }) }] : []),
          ]}
        />
      ) : null,
    [canEdit, canDelete],
  )

  const columns = useMemo<ColumnDef<Fornecedor>[]>(
    () => [
      { accessorKey: 'razaoSocial', header: 'Razão social', cell: ({ getValue }) => <span className="font-medium">{getValue<string>()}</span> },
      { accessorKey: 'nomeFantasia', header: 'Fantasia', cell: ({ getValue }) => muted(getValue<string | null>()) },
      {
        accessorKey: 'cnpj',
        header: 'CNPJ',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ getValue }) => <span className="font-mono text-sm tabular-nums">{getValue<string | null>() ? formatCnpj(getValue<string>()) : '—'}</span>,
      },
      {
        accessorKey: 'telefone',
        header: 'Telefone',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ getValue }) => <span className="tabular-nums">{getValue<string | null>() ? formatPhone(getValue<string>()) : '—'}</span>,
      },
      { accessorKey: 'responsavel', header: 'Responsável', cell: ({ getValue }) => muted(getValue<string | null>()) },
      { accessorKey: 'cidade', header: 'Cidade', cell: ({ getValue }) => muted(getValue<string | null>()) },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => actionsFor(row.original),
      },
    ],
    [actionsFor],
  )

  const chips = cidade ? [{ key: 'cidade', label: `Cidade: ${cidade}`, onRemove: () => onSearchChange({ cidade: undefined, page: undefined }) }] : []
  const filtered = !!(text || cidade)

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          title="Fornecedores"
          actions={
            <>
              <FilterSheet<FilterDraft>
                values={{ cidade: cidade ?? '' }}
                emptyValues={{ cidade: '' }}
                activeCount={chips.length}
                onApply={(v) => onSearchChange({ cidade: v.cidade.trim() || undefined, page: undefined })}
              >
                <TextInput<FilterDraft> name="cidade" label="Cidade" placeholder="Buscar por cidade" maxLength={100} />
              </FilterSheet>
              {canCreate && <CreateButton label="Novo fornecedor" onClick={() => setDialog({ type: 'create' })} />}
            </>
          }
        />
      }
      toolbar={
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput
            value={text ?? ''}
            placeholder="Buscar por razão social, fantasia ou CNPJ"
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
        getRowId={(f) => f.id}
        renderCard={(f) => (
          <div className="flex items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <span className="truncate font-medium">{f.razaoSocial}</span>
              {f.nomeFantasia && <span className="text-muted-foreground truncate text-sm">{f.nomeFantasia}</span>}
              <span className="text-muted-foreground text-xs tabular-nums">
                {[f.cnpj && formatCnpj(f.cnpj), f.telefone && formatPhone(f.telefone), f.cidade].filter(Boolean).join(' · ') || '—'}
              </span>
              {f.responsavel && <span className="text-muted-foreground text-xs">Responsável: {f.responsavel}</span>}
            </div>
            <div className="-mt-1 -mr-1">{actionsFor(f)}</div>
          </div>
        )}
        emptyText={filtered ? 'Nenhum fornecedor encontrado com esses filtros.' : 'Nenhum fornecedor cadastrado.'}
      />

      <FornecedorFormDialog
        open={dialog?.type === 'create' || dialog?.type === 'edit'}
        onOpenChange={close}
        fornecedor={dialog?.type === 'edit' ? dialog.fornecedor : undefined}
        onSubmit={async (input) => {
          if (dialog?.type === 'edit') {
            await update.mutateAsync({ id: dialog.fornecedor.id, input })
            toast.success('Fornecedor atualizado.')
          } else {
            await create.mutateAsync(input)
            toast.success('Fornecedor cadastrado.')
          }
        }}
      />
      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onOpenChange={close}
        title="Excluir fornecedor?"
        description={
          dialog?.type === 'delete' && (
            <>
              <strong>{dialog.fornecedor.razaoSocial}</strong> será excluído. Esta ação não pode ser desfeita.
            </>
          )
        }
        confirmLabel="Excluir"
        onConfirm={async () => {
          if (dialog?.type !== 'delete') return
          await remove.mutateAsync(dialog.fornecedor.id)
          toast.success('Fornecedor excluído.')
        }}
      />
    </PageLayout>
  )
}
