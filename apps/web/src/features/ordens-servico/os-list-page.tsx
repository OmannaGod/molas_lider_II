import { type OsListItem, PERMISSIONS, type TipoOs } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { BarChart3, Eye, FileText, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { COMPACT_ACTION, COMPACT_LABEL, ChoiceTabs, CreateButton, DataPagination, DataTable, FilterSheet, PageHeader, PageLayout } from '@/components/data'
import { DateInput, Select, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { usePermission } from '@/features/auth/use-permission'
import { ClienteSelect } from '@/features/clientes/cliente-select'
import { useClampPage } from '@/hooks/use-clamp-page'
import { formatIsoDateBR, fromIsoDate, toIsoDate } from '@/lib/date'
import { formatPlaca } from '@/lib/masks'
import { cn } from '@/lib/utils'
import { osListQuery, useOsMutations } from './os-api'
import { OsChartDialog } from './os-chart-dialog'
import { MESES, brl, osCodigo } from './os-format'
import { OsFormDialog } from './os-form-dialog'
import { type OsSearch, hojeSP, periodo } from './os-search'
import { CardConfirm, InlineConfirm, RecordCard, TipoPagamentoBadge, TiposPagamentoCell } from './os-ui'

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

type DialogState = { type: 'create' } | { type: 'chart' } | null

interface OsListPageProps {
  search: OsSearch
  onSearchChange: (patch: Partial<OsSearch>) => void
}

/** Ordens de serviço e orçamentos (igual ao postomolas): abas, filtros do mês, lista com totais e ações na linha. */
export function OsListPage({ search, onSearchChange }: OsListPageProps) {
  const navigate = useNavigate()
  const { page = 1, tipo = 'SERVICO', placa, clienteId, clienteNome } = search
  const [hoje] = useState(() => hojeSP())
  const per = periodo(search, hoje)
  const canCobrancas = usePermission(PERMISSIONS.COBRANCAS_VER)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [deleting, setDeleting] = useState<number | null>(null)
  const pickedCliente = useRef<string | undefined>(clienteNome)
  const close = (open: boolean) => !open && setDialog(null)

  const list = useQuery(osListQuery({ tipo, page, pageSize: PAGE_SIZE, ...per, placa, clienteId }))
  const { create, converter, remove } = useOsMutations()

  const goToPage = useCallback((p: number) => onSearchChange({ page: p > 1 ? p : undefined }), [onSearchChange])
  useClampPage(list.data?.meta, page, goToPage)

  const abrir = useCallback((numero: number) => navigate({ to: '/ordens-servico/$numero', params: { numero } }), [navigate])

  const converterOs = useCallback(
    async (numero: number) => {
      try {
        await converter.mutateAsync(numero)
        toast.success('Orçamento convertido para OS!')
      } catch {
        toast.error('Erro ao converter orçamento.')
      }
    },
    [converter],
  )

  const excluir = useCallback(
    async (numero: number) => {
      try {
        await remove.mutateAsync(numero)
        toast.success('OS excluída.')
      } catch {
        toast.error('Erro ao excluir OS.')
      } finally {
        setDeleting(null)
      }
    },
    [remove, setDeleting],
  )

  const columns = useMemo<ColumnDef<OsListItem>[]>(() => {
    const money = (key: keyof OsListItem, header: string, bold = false): ColumnDef<OsListItem> => ({
      accessorKey: key,
      header,
      meta: { className: 'text-right whitespace-nowrap' },
      cell: ({ getValue }) => <span className={cn('tabular-nums', bold ? 'font-semibold text-neutral-800' : 'text-neutral-700')}>{brl(getValue<number>())}</span>,
    })
    return [
      { id: 'numero', header: 'Nº OS', meta: { className: 'whitespace-nowrap' }, cell: ({ row }) => <span className="font-semibold text-neutral-800">#{osCodigo(row.original)}</span> },
      { accessorKey: 'data', header: 'Data', meta: { className: 'whitespace-nowrap' }, cell: ({ getValue }) => <span className="tabular-nums">{formatIsoDateBR(getValue<string>())}</span> },
      { id: 'cliente', header: 'Cliente', meta: { className: 'w-36' }, cell: ({ row }) => <span className="block max-w-36 truncate font-medium text-neutral-800">{row.original.cliente.nome}</span> },
      { accessorKey: 'placa', header: 'Placa', cell: ({ getValue }) => (getValue<string | null>() ? formatPlaca(getValue<string>()) : '—') },
      { accessorKey: 'modelo', header: 'Modelo', cell: ({ getValue }) => getValue<string | null>() || '—' },
      money('totalServicos', 'Total Serviços'),
      money('totalMateriais', 'Total Materiais'),
      money('totalGeral', 'Total Geral', true),
      {
        accessorKey: 'desconto',
        header: 'Desconto',
        meta: { className: 'text-right whitespace-nowrap' },
        cell: ({ getValue }) => (getValue<number>() > 0 ? <span className="text-warning font-medium tabular-nums">{brl(getValue<number>())}</span> : '—'),
      },
      money('totalComDesconto', 'Total c/ Desconto', true),
      { id: 'pagamento', header: 'Pagamento', cell: ({ row }) => <TiposPagamentoCell tipos={row.original.tiposPagamento} /> },
      {
        id: 'acoes',
        header: 'Ações',
        meta: { className: 'whitespace-nowrap' },
        cell: ({ row }) => {
          const os = row.original
          if (deleting === os.numero) return <InlineConfirm busy={remove.isPending} onYes={() => void excluir(os.numero)} onNo={() => setDeleting(null)} />
          return (
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" title="Ver" onClick={() => void abrir(os.numero)}>
                <Eye aria-hidden="true" />
                Ver
              </Button>
              {os.tipo === 'ORCAMENTO' && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  title="Converter para Ordem de Serviço"
                  aria-label={`Converter orçamento #${osCodigo(os)} para OS`}
                  className="h-7 border-emerald-200 bg-emerald-50 px-2.5 text-xs text-emerald-700 hover:bg-emerald-100 hover:text-emerald-700"
                  disabled={converter.isPending}
                  onClick={() => void converterOs(os.numero)}
                >
                  → OS
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                title="Excluir"
                aria-label={`Excluir OS #${osCodigo(os)}`}
                className="hover:text-destructive hover:bg-destructive/10 size-7 text-neutral-400"
                onClick={() => setDeleting(os.numero)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          )
        },
      },
    ]
  }, [abrir, converter.isPending, converterOs, deleting, excluir, remove.isPending, setDeleting])

  const renderCard = (os: OsListItem) => (
    <RecordCard
      title={`#${osCodigo(os)}`}
      badge={os.tiposPagamento.length ? os.tiposPagamento.map((t) => <TipoPagamentoBadge key={t} tipo={t} />) : null}
      fields={[
        { label: 'Cliente', value: os.cliente.nome, full: true, className: 'font-medium' },
        { label: 'Data', value: formatIsoDateBR(os.data) },
        { label: 'Placa', value: os.placa ? formatPlaca(os.placa) : '—' },
        { label: 'Modelo', value: os.modelo || '—' },
        { label: 'Total c/ Desconto', value: brl(os.totalComDesconto), className: 'font-semibold' },
      ]}
      actions={
        deleting === os.numero ? (
          <CardConfirm text={`Excluir OS #${osCodigo(os)}?`} yesLabel="Sim, excluir" busy={remove.isPending} onYes={() => void excluir(os.numero)} onNo={() => setDeleting(null)} />
        ) : (
          <>
            <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => void abrir(os.numero)}>
              <Eye aria-hidden="true" />
              Ver
            </Button>
            {os.tipo === 'ORCAMENTO' && (
              <Button
                type="button"
                variant="outline"
                title="Converter para Ordem de Serviço"
                className="h-10 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-700"
                disabled={converter.isPending}
                onClick={() => void converterOs(os.numero)}
              >
                → OS
              </Button>
            )}
            <Button type="button" variant="outline" size="icon" title="Excluir" aria-label={`Excluir OS #${osCodigo(os)}`} className="text-destructive size-10" onClick={() => setDeleting(os.numero)}>
              <Trash2 aria-hidden="true" />
            </Button>
          </>
        )
      }
    />
  )

  const anoOptions = Array.from({ length: 6 }, (_, i) => String(hoje.ano - 2 + i)).map((v) => ({ value: v, label: v }))
  const activeCount = [per.data || search.ano || search.mes, placa, clienteId].filter(Boolean).length

  return (
    <PageLayout
      content="fill"
      header={
        <PageHeader
          eyebrow="Oficina · Cadastro"
          title="Ordens de Serviço"
          leading={
            <ChoiceTabs
              variant="underline"
              label="Tipo"
              options={TABS}
              value={tipo}
              onChange={(t) => {
                setDeleting(null)
                onSearchChange({ tipo: t === 'SERVICO' ? undefined : t, page: undefined })
              }}
            />
          }
          actions={
            <>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button type="button" variant="outline" size="icon" aria-label="Atualizar" onClick={() => void list.refetch()}>
                    <RefreshCw className={cn(list.isFetching && 'animate-spin')} aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Atualizar</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className={cn('border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 hover:text-amber-800', COMPACT_ACTION)}
                    onClick={() => setDialog({ type: 'chart' })}
                  >
                    <BarChart3 aria-hidden="true" />
                    <span className={COMPACT_LABEL}>Gráfico</span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="xl:hidden">Gráfico</TooltipContent>
              </Tooltip>
              {canCobrancas && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button type="button" variant="outline" className={cn('border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary', COMPACT_ACTION)} asChild>
                      <Link to="/cobrancas">
                        <FileText aria-hidden="true" />
                        <span className={COMPACT_LABEL}>Cobranças</span>
                      </Link>
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent className="xl:hidden">Cobranças</TooltipContent>
                </Tooltip>
              )}
              <FilterSheet<FilterDraft>
                triggerLabel="Filtrar"
                values={{
                  ano: String(per.ano ?? hoje.ano),
                  mes: String(per.mes ?? hoje.mes),
                  data: per.data ? fromIsoDate(per.data) : null,
                  placa: placa ?? '',
                  clienteId: clienteId ?? '',
                }}
                emptyValues={{ ano: String(hoje.ano), mes: String(hoje.mes), data: null, placa: '', clienteId: '' }}
                activeCount={activeCount}
                onApply={(v) => {
                  const atual = v.ano === String(hoje.ano) && v.mes === String(hoje.mes)
                  setDeleting(null)
                  onSearchChange({
                    data: v.data ? toIsoDate(v.data) : undefined,
                    ano: v.data || atual ? undefined : Number(v.ano),
                    mes: v.data || atual ? undefined : Number(v.mes),
                    placa: v.placa.trim().toUpperCase() || undefined,
                    clienteId: v.clienteId || undefined,
                    clienteNome: v.clienteId ? (v.clienteId === clienteId ? clienteNome : pickedCliente.current) : undefined,
                    page: undefined,
                  })
                }}
              >
                <Select<FilterDraft> name="ano" label="Ano" options={anoOptions} />
                <Select<FilterDraft> name="mes" label="Mês" options={MES_OPTIONS} />
                <DateInput<FilterDraft> name="data" label="Data" />
                <TextInput<FilterDraft> name="placa" label="Placa" placeholder="Buscar placa..." maxLength={8} format={(v) => v.toUpperCase()} />
                <ClienteSelect<FilterDraft>
                  name="clienteId"
                  label="Cliente"
                  initial={clienteId ? { id: clienteId, nome: clienteNome ?? '…', documento: null } : null}
                  onPick={(c) => (pickedCliente.current = c?.nome)}
                />
              </FilterSheet>
              <CreateButton label="Nova OS" onClick={() => setDialog({ type: 'create' })} />
            </>
          }
        />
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
        renderCard={renderCard}
        emptyText="Nenhuma OS encontrada"
        emptyHint="Clique em + Nova OS para cadastrar."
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
      {dialog?.type === 'chart' && <OsChartDialog open onOpenChange={close} ano={per.ano ?? hoje.ano} />}
    </PageLayout>
  )
}
