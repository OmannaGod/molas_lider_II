import { type OsListItem, PERMISSIONS, type TipoOs } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { BarChart3, CheckCircle2, Eye, Receipt, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  ChoiceTabs,
  ConfirmDialog,
  CreateButton,
  DataPagination,
  DataTable,
  FilterChips,
  FilterSheet,
  PageHeader,
  PageLayout,
  RowActions,
} from '@/components/data'
import { DateInput, Select, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { usePermission } from '@/features/auth/use-permission'
import { ClienteSelect } from '@/features/clientes/cliente-select'
import { useClampPage } from '@/hooks/use-clamp-page'
import { getErrorMessage } from '@/lib/api'
import { formatIsoDateBR, fromIsoDate, toIsoDate } from '@/lib/date'
import { formatPlaca } from '@/lib/masks'
import { cn } from '@/lib/utils'
import { osListQuery, useOsMutations } from './os-api'
import { OsChartDialog } from './os-chart-dialog'
import { MESES, brl, osTitulo } from './os-format'
import { OsFormDialog } from './os-form-dialog'
import { type OsSearch, hojeSP, periodo } from './os-search'
import { TiposPagamentoCell } from './os-ui'

const PAGE_SIZE = 15

const TABS: { value: TipoOs; label: string }[] = [
  { value: 'SERVICO', label: 'Ordens de Serviço' },
  { value: 'ORCAMENTO', label: 'Orçamentos' },
]

const MES_OPTIONS = MESES.map((label, i) => ({ value: String(i + 1), label }))

interface FilterDraft {
  ano: string
  mes: string
  data: Date | null
  placa: string
  clienteId: string
}

type DialogState = { type: 'create' } | { type: 'delete'; os: OsListItem } | { type: 'chart' } | null

interface OsListPageProps {
  search: OsSearch
  onSearchChange: (patch: Partial<OsSearch>) => void
}

/** Ordens de serviço e orçamentos: abas, filtros (período, placa, cliente), lista com totais e resumo do filtro. */
export function OsListPage({ search, onSearchChange }: OsListPageProps) {
  const navigate = useNavigate()
  const { page = 1, tipo = 'SERVICO', placa, clienteId, clienteNome } = search
  const [hoje] = useState(() => hojeSP())
  const per = periodo(search, hoje)
  const canCreate = usePermission(PERMISSIONS.ORDENS_SERVICO_CRIAR)
  const canEdit = usePermission(PERMISSIONS.ORDENS_SERVICO_EDITAR)
  const canDelete = usePermission(PERMISSIONS.ORDENS_SERVICO_EXCLUIR)
  const canCobrancas = usePermission(PERMISSIONS.COBRANCAS_VER)
  const [dialog, setDialog] = useState<DialogState>(null)
  const pickedCliente = useRef<string | undefined>(clienteNome)
  const close = (open: boolean) => !open && setDialog(null)

  const list = useQuery(osListQuery({ tipo, page, pageSize: PAGE_SIZE, ...per, placa, clienteId }))
  const { create, converter, remove } = useOsMutations()

  const goToPage = useCallback((p: number) => onSearchChange({ page: p > 1 ? p : undefined }), [onSearchChange])
  useClampPage(list.data?.meta, page, goToPage)

  const abrir = useCallback((numero: number) => navigate({ to: '/ordens-servico/$numero', params: { numero } }), [navigate])

  const converterOs = useCallback(
    async (os: OsListItem) => {
      try {
        await converter.mutateAsync(os.numero)
        toast.success('Orçamento convertido para OS!')
      } catch (err) {
        toast.error(getErrorMessage(err))
      }
    },
    [converter],
  )

  const actionsFor = useCallback(
    (os: OsListItem) => (
      <RowActions
        label={`Ações de ${osTitulo(os.tipo, os.numero)}`}
        actions={[
          { label: 'Ver', icon: Eye, onSelect: () => void abrir(os.numero) },
          ...(os.tipo === 'ORCAMENTO' && canEdit ? [{ label: 'Converter em OS', icon: CheckCircle2, onSelect: () => void converterOs(os) }] : []),
          ...(canDelete ? [{ label: 'Excluir', icon: Trash2, destructive: true, onSelect: () => setDialog({ type: 'delete', os }) }] : []),
        ]}
      />
    ),
    [abrir, canEdit, canDelete, converterOs, setDialog],
  )

  const columns = useMemo<ColumnDef<OsListItem>[]>(() => {
    const money = (key: keyof OsListItem, header: string, bold = false): ColumnDef<OsListItem> => ({
      accessorKey: key,
      header,
      meta: { className: 'text-right whitespace-nowrap' },
      cell: ({ getValue }) => <span className={cn('tabular-nums', bold && 'font-semibold')}>{brl(getValue<number>())}</span>,
    })
    return [
      {
        accessorKey: 'numero',
        header: 'Nº OS',
        meta: { className: 'w-20' },
        cell: ({ row }) => (
          <Link to="/ordens-servico/$numero" params={{ numero: row.original.numero }} className="font-semibold hover:underline">
            #{row.original.numero}
          </Link>
        ),
      },
      { accessorKey: 'data', header: 'Data', meta: { className: 'whitespace-nowrap' }, cell: ({ getValue }) => <span className="tabular-nums">{formatIsoDateBR(getValue<string>())}</span> },
      { id: 'cliente', header: 'Cliente', cell: ({ row }) => <span className="block max-w-40 truncate">{row.original.cliente.nome}</span> },
      { accessorKey: 'placa', header: 'Placa', cell: ({ getValue }) => <span className="font-mono text-sm">{getValue<string | null>() ? formatPlaca(getValue<string>()) : '—'}</span> },
      { accessorKey: 'modelo', header: 'Modelo', cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string | null>() || '—'}</span> },
      money('totalServicos', 'Total serviços'),
      money('totalMateriais', 'Total materiais'),
      money('totalGeral', 'Total geral', true),
      {
        accessorKey: 'desconto',
        header: 'Desconto',
        meta: { className: 'text-right whitespace-nowrap' },
        cell: ({ getValue }) => (getValue<number>() > 0 ? <span className="text-warning tabular-nums">{brl(getValue<number>())}</span> : <span className="text-muted-foreground">—</span>),
      },
      money('totalComDesconto', 'Total c/ desconto', true),
      { id: 'pagamento', header: 'Pagamento', cell: ({ row }) => <TiposPagamentoCell tipos={row.original.tiposPagamento} /> },
      {
        id: 'actions',
        header: () => <span className="sr-only">Ações</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => actionsFor(row.original),
      },
    ]
  }, [actionsFor])

  const chips = [
    per.data
      ? { key: 'periodo', label: `Data: ${formatIsoDateBR(per.data)}`, onRemove: () => onSearchChange({ data: undefined, page: undefined }) }
      : search.ano
        ? {
            key: 'periodo',
            label: `Período: ${per.mes ? `${MESES[per.mes - 1]}/` : ''}${per.ano}`,
            onRemove: () => onSearchChange({ ano: undefined, mes: undefined, page: undefined }),
          }
        : null,
    placa ? { key: 'placa', label: `Placa: ${placa}`, onRemove: () => onSearchChange({ placa: undefined, page: undefined }) } : null,
    clienteId ? { key: 'cliente', label: `Cliente: ${clienteNome ?? '…'}`, onRemove: () => onSearchChange({ clienteId: undefined, clienteNome: undefined, page: undefined }) } : null,
  ].filter((c) => c !== null)

  const anoOptions = Array.from({ length: 6 }, (_, i) => String(hoje.ano - 2 + i)).map((v) => ({ value: v, label: v }))
  const resumo = list.data?.resumo
  const periodoLabel = per.data ? formatIsoDateBR(per.data) : `${per.mes ? `${MESES[per.mes - 1]} de ` : ''}${per.ano}`

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          title="Ordens de Serviço"
          actions={
            <>
              <Button type="button" variant="outline" onClick={() => setDialog({ type: 'chart' })}>
                <BarChart3 aria-hidden="true" />
                <span className="max-sm:sr-only">Gráfico</span>
              </Button>
              {canCobrancas && (
                <Button type="button" variant="outline" asChild>
                  <Link to="/cobrancas">
                    <Receipt aria-hidden="true" />
                    <span className="max-sm:sr-only">Cobranças</span>
                  </Link>
                </Button>
              )}
              <FilterSheet<FilterDraft>
                values={{
                  ano: String(per.ano ?? hoje.ano),
                  mes: per.mes ? String(per.mes) : '',
                  data: per.data ? fromIsoDate(per.data) : null,
                  placa: placa ?? '',
                  clienteId: clienteId ?? '',
                }}
                emptyValues={{ ano: String(hoje.ano), mes: String(hoje.mes), data: null, placa: '', clienteId: '' }}
                activeCount={chips.length}
                onApply={(v) => {
                  const atual = v.ano === String(hoje.ano) && v.mes === String(hoje.mes)
                  onSearchChange({
                    data: v.data ? toIsoDate(v.data) : undefined,
                    ano: v.data || atual ? undefined : Number(v.ano),
                    mes: v.data || atual || !v.mes ? undefined : Number(v.mes),
                    placa: v.placa.trim().toUpperCase() || undefined,
                    clienteId: v.clienteId || undefined,
                    clienteNome: v.clienteId ? (v.clienteId === clienteId ? clienteNome : pickedCliente.current) : undefined,
                    page: undefined,
                  })
                }}
              >
                <div className="grid grid-cols-2 gap-4">
                  <Select<FilterDraft> name="ano" label="Ano" options={anoOptions} />
                  <Select<FilterDraft> name="mes" label="Mês" options={MES_OPTIONS} clearable placeholder="Todos" />
                </div>
                <DateInput<FilterDraft> name="data" label="Data" description="Com data, o ano e o mês são ignorados." />
                <TextInput<FilterDraft> name="placa" label="Placa" placeholder="Buscar placa..." maxLength={8} format={(v) => v.toUpperCase()} />
                <ClienteSelect<FilterDraft>
                  name="clienteId"
                  label="Cliente"
                  initial={clienteId ? { id: clienteId, nome: clienteNome ?? '…', documento: null } : null}
                  onPick={(c) => (pickedCliente.current = c?.nome)}
                />
              </FilterSheet>
              {canCreate && <CreateButton label="Nova OS" onClick={() => setDialog({ type: 'create' })} />}
            </>
          }
        />
      }
      toolbar={
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <ChoiceTabs label="Tipo" options={TABS} value={tipo} onChange={(t) => onSearchChange({ tipo: t === 'SERVICO' ? undefined : t, page: undefined })} />
            <FilterChips chips={chips} />
          </div>
          {resumo && (
            <p className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Resumo do filtro">
              <span>
                {periodoLabel}: <strong className="text-foreground tabular-nums">{resumo.quantidade}</strong> {resumo.quantidade === 1 ? 'registro' : 'registros'}
              </span>
              <span>
                Total geral: <strong className="text-foreground tabular-nums">{brl(resumo.totalGeral)}</strong>
              </span>
              {resumo.desconto > 0 && (
                <span>
                  Desconto: <strong className="text-warning tabular-nums">{brl(resumo.desconto)}</strong>
                </span>
              )}
              <span>
                Total c/ desconto: <strong className="text-foreground tabular-nums">{brl(resumo.totalComDesconto)}</strong>
              </span>
            </p>
          )}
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
        getRowId={(os) => String(os.numero)}
        renderCard={(os) => (
          <div className="flex items-start gap-2">
            <div className="grid min-w-0 flex-1 gap-1">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Link to="/ordens-servico/$numero" params={{ numero: os.numero }} className="font-semibold">
                  #{os.numero}
                </Link>
                <TiposPagamentoCell tipos={os.tiposPagamento} all />
              </div>
              <span className="truncate font-medium">{os.cliente.nome}</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {[formatIsoDateBR(os.data), os.placa && formatPlaca(os.placa), os.modelo].filter(Boolean).join(' · ')}
              </span>
              <span className="text-sm font-semibold tabular-nums">{brl(os.totalComDesconto)}</span>
            </div>
            <div className="-mt-1 -mr-1">{actionsFor(os)}</div>
          </div>
        )}
        emptyText={tipo === 'ORCAMENTO' ? 'Nenhum orçamento encontrado.' : 'Nenhuma OS encontrada.'}
      />

      <OsFormDialog
        open={dialog?.type === 'create'}
        onOpenChange={close}
        onSubmit={async (input) => {
          const os = await create.mutateAsync(input)
          toast.success('OS criada com sucesso!')
          void abrir(os.numero)
        }}
      />
      {dialog?.type === 'chart' && <OsChartDialog open onOpenChange={close} anoInicial={per.ano ?? hoje.ano} />}
      <ConfirmDialog
        open={dialog?.type === 'delete'}
        onOpenChange={close}
        title={dialog?.type === 'delete' ? `Excluir ${osTitulo(dialog.os.tipo, dialog.os.numero)}?` : 'Excluir?'}
        description="Os serviços, materiais, pagamentos e pendências também serão excluídos. Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        onConfirm={async () => {
          if (dialog?.type !== 'delete') return
          await remove.mutateAsync(dialog.os.numero)
          toast.success('OS excluída.')
        }}
      />
    </PageLayout>
  )
}
