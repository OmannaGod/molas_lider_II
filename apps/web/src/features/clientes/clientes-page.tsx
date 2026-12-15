import { type ClienteListItem, PERMISSIONS, type TipoCliente } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Car, FileText, Pencil, Trash2 } from 'lucide-react'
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
import { Select, TextInput } from '@/components/form'
import { Badge } from '@/components/ui/badge'
import { usePermission } from '@/features/auth/use-permission'
import { DocumentosDialog } from '@/features/documentos/documentos-dialog'
import { useClampPage } from '@/hooks/use-clamp-page'
import { formatDocumento, formatPhone } from '@/lib/masks'
import { cn } from '@/lib/utils'
import { TIPO_LABELS } from './cliente-form'
import { ClienteFormDialog } from './cliente-form-dialog'
import type { ClienteSearch } from './cliente-search'
import { clientesListQuery, useClienteMutations } from './clientes-api'
import { VeiculosDialog } from './veiculos-dialog'

/** Padrão da API para clientes. */
const PAGE_SIZE = 15

const TIPO_OPTIONS = [
  { value: 'JURIDICA', label: 'Jurídica' },
  { value: 'FISICA', label: 'Física' },
]

interface FilterDraft {
  tipo: string
  cidade: string
}

type DialogState =
  | { type: 'create' }
  | { type: 'edit'; cliente: ClienteListItem }
  | { type: 'delete'; cliente: ClienteListItem }
  | { type: 'veiculos'; cliente: ClienteListItem }
  | { type: 'documentos'; cliente: ClienteListItem }
  | null

interface ClientesPageProps {
  search: ClienteSearch
  onSearchChange: (patch: Partial<ClienteSearch>) => void
}

const cityUf = (c: ClienteListItem) => [c.cidade, c.uf].filter(Boolean).join('/') || '—'
const documento = (c: ClienteListItem) => (c.documento ? formatDocumento(c.documento, c.tipo) : null)

function TipoBadge({ tipo }: { tipo: TipoCliente }) {
  return (
    <Badge variant="outline" className={cn(tipo === 'FISICA' ? 'border-brand-200 bg-brand-50 text-brand-700' : 'text-muted-foreground')}>
      {TIPO_LABELS[tipo]}
    </Badge>
  )
}

/** Cadastro de clientes: busca (nome, documento, placa), filtros tipo/cidade, lista paginada, modal de cadastro e veículos. */
export function ClientesPage({ search, onSearchChange }: ClientesPageProps) {
  const { page = 1, search: text, tipo, cidade } = search
  const canCreate = usePermission(PERMISSIONS.CLIENTES_CRIAR)
  const canEdit = usePermission(PERMISSIONS.CLIENTES_EDITAR)
  const canDelete = usePermission(PERMISSIONS.CLIENTES_EXCLUIR)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)

  const list = useQuery(clientesListQuery({ page, pageSize: PAGE_SIZE, search: text, tipo, cidade }))
  const { create, update, remove } = useClienteMutations()

  const goToPage = useCallback((p: number) => onSearchChange({ page: p > 1 ? p : undefined }), [onSearchChange])
  useClampPage(list.data?.meta, page, goToPage)

  const actionsFor = useCallback(
    (c: ClienteListItem) => (
      <RowActions
        label={`Ações de ${c.nome}`}
        actions={[
          { label: 'Veículos', icon: Car, onSelect: () => setDialog({ type: 'veiculos', cliente: c }) },
          { label: 'Documentos', icon: FileText, onSelect: () => setDialog({ type: 'documentos', cliente: c }) },
          ...(canEdit ? [{ label: 'Editar', icon: Pencil, onSelect: () => setDialog({ type: 'edit', cliente: c }) }] : []),
          ...(canDelete ? [{ label: 'Excluir', icon: Trash2, destructive: true, onSelect: () => setDialog({ type: 'delete', cliente: c }) }] : []),
        ]}
      />
    ),
    [canEdit, canDelete],
  )

  const columns = useMemo<ColumnDef<ClienteListItem>[]>(
    () => [
      { accessorKey: 'nome', header: 'Nome', cell: ({ getValue }) => <span className="font-medium">{getValue<string>()}</span> },
      { accessorKey: 'tipo', header: 'Tipo', meta: { className: 'w-24' }, cell: ({ getValue }) => <TipoBadge tipo={getValue<TipoCliente>()} /> },
      {
        id: 'documento',
        header: 'Documento',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ row }) => <span className="font-mono text-sm tabular-nums">{documento(row.original) ?? '—'}</span>,
      },
      {
        accessorKey: 'razaoSocial',
        header: 'Razão social',
        cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string | null>() || '—'}</span>,
      },
      {
        accessorKey: 'telefone',
        header: 'Telefone',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ getValue }) => <span className="tabular-nums">{getValue<string | null>() ? formatPhone(getValue<string>()) : '—'}</span>,
      },
      { id: 'cidade', header: 'Cidade/UF', cell: ({ row }) => <span className="text-muted-foreground">{cityUf(row.original)}</span> },
      {
        accessorKey: 'veiculosCount',
        header: 'Veículos',
        meta: { className: 'w-20 text-right' },
        cell: ({ getValue }) => <span className="tabular-nums">{getValue<number>()}</span>,
      },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => actionsFor(row.original),
      },
    ],
    [actionsFor],
  )

  const tipoLabel = TIPO_OPTIONS.find((o) => o.value === tipo)?.label
  const chips = [
    ...(tipoLabel ? [{ key: 'tipo', label: `Tipo: ${tipoLabel}`, onRemove: () => onSearchChange({ tipo: undefined, page: undefined }) }] : []),
    ...(cidade ? [{ key: 'cidade', label: `Cidade: ${cidade}`, onRemove: () => onSearchChange({ cidade: undefined, page: undefined }) }] : []),
  ]
  const filtered = !!(text || tipo || cidade)

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          title="Clientes"
          actions={
            <>
              <FilterSheet<FilterDraft>
                values={{ tipo: tipo ?? '', cidade: cidade ?? '' }}
                emptyValues={{ tipo: '', cidade: '' }}
                activeCount={chips.length}
                onApply={(v) =>
                  onSearchChange({ tipo: (v.tipo || undefined) as ClienteSearch['tipo'], cidade: v.cidade.trim() || undefined, page: undefined })
                }
              >
                <Select<FilterDraft> name="tipo" label="Tipo" options={TIPO_OPTIONS} clearable placeholder="Todos" />
                <TextInput<FilterDraft> name="cidade" label="Cidade" placeholder="Buscar por cidade" maxLength={100} />
              </FilterSheet>
              {canCreate && <CreateButton label="Novo cliente" onClick={() => setDialog({ type: 'create' })} />}
            </>
          }
        />
      }
      toolbar={
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <SearchInput
            value={text ?? ''}
            placeholder="Buscar por nome, documento ou placa"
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
                <span className="truncate font-medium">{c.nome}</span>
                <TipoBadge tipo={c.tipo} />
              </div>
              {c.razaoSocial && <span className="text-muted-foreground truncate text-sm">{c.razaoSocial}</span>}
              <span className="text-muted-foreground text-xs tabular-nums">
                {[documento(c), c.telefone && formatPhone(c.telefone), (c.cidade || c.uf) && cityUf(c)].filter(Boolean).join(' · ') || '—'}
              </span>
              <span className="text-muted-foreground flex items-center gap-1 text-xs tabular-nums">
                <Car className="size-3.5" aria-hidden="true" />
                {c.veiculosCount === 1 ? '1 veículo' : `${c.veiculosCount} veículos`}
              </span>
            </div>
            <div className="-mt-1 -mr-1">{actionsFor(c)}</div>
          </div>
        )}
        emptyText={filtered ? 'Nenhum cliente encontrado com esses filtros.' : 'Nenhum cliente cadastrado.'}
      />

      <ClienteFormDialog
        open={dialog?.type === 'create' || dialog?.type === 'edit'}
        onOpenChange={close}
        cliente={dialog?.type === 'edit' ? dialog.cliente : undefined}
        onSubmit={async (input) => {
          if (dialog?.type === 'edit') {
            await update.mutateAsync({ id: dialog.cliente.id, input })
            toast.success('Cliente atualizado.')
          } else {
            await create.mutateAsync(input)
            toast.success('Cliente cadastrado.')
          }
        }}
      />
      {dialog?.type === 'veiculos' && <VeiculosDialog open onOpenChange={close} cliente={dialog.cliente} canEdit={canEdit} />}
      {dialog?.type === 'documentos' && (
        <DocumentosDialog
          open
          onOpenChange={close}
          escopo="clientes"
          dono={{ id: dialog.cliente.id, nome: dialog.cliente.nome }}
          canEdit={canEdit}
          canDelete={canDelete}
        />
      )}
      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onOpenChange={close}
        title="Excluir cliente?"
        description={
          dialog?.type === 'delete' && (
            <>
              <strong>{dialog.cliente.nome}</strong>, os veículos e os documentos dele serão excluídos. Esta ação não pode ser desfeita.
            </>
          )
        }
        confirmLabel="Excluir"
        onConfirm={async () => {
          if (dialog?.type !== 'delete') return
          await remove.mutateAsync(dialog.cliente.id)
          toast.success('Cliente excluído.')
        }}
      />
    </PageLayout>
  )
}
