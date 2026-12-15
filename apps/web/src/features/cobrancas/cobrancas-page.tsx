import { type Cobranca, type ListCobrancasQuery, PERMISSIONS, STATUS_PAGAMENTO, type TipoCobranca } from '@molas/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft, BarChart3, Printer, Repeat } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ChoiceTabs, DataPagination, DataTable, FilterChips, FilterSheet, PageHeader, PageLayout } from '@/components/data'
import { Select, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { usePermission } from '@/features/auth/use-permission'
import { MESES, STATUS_PAGAMENTO_LABEL, brl } from '@/features/ordens-servico/os-format'
import { hojeSP } from '@/features/ordens-servico/os-search'
import { StatusPagamentoBadge } from '@/features/ordens-servico/os-ui'
import { useClampPage } from '@/hooks/use-clamp-page'
import { getErrorMessage } from '@/lib/api'
import { formatIsoDateBR } from '@/lib/date'
import { formatPlaca } from '@/lib/masks'
import { CobrancaChartDialog } from './cobranca-chart-dialog'
import type { CobrancaSearch } from './cobranca-search'
import { cobrancasListQuery, useCobrancaMutations } from './cobrancas-api'
import { cobrancasPrintHtml } from './cobrancas-print'

const PAGE_SIZE = 20
/** 100 por página: até 10.000 parcelas por impressão. */
const MAX_PRINT_PAGES = 100

const TABS: { value: TipoCobranca; label: string }[] = [
  { value: 'BOLETO', label: 'Boletos' },
  { value: 'PIX', label: 'PIX' },
]

interface FilterDraft {
  os: string
  nf: string
  nfs: string
  cliente: string
  placa: string
  ano: string
  mes: string
  status: string
}

const EMPTY: FilterDraft = { os: '', nf: '', nfs: '', cliente: '', placa: '', ano: '', mes: '', status: '' }
const MES_OPTIONS = MESES.map((label, i) => ({ value: String(i + 1), label }))
const STATUS_OPTIONS = STATUS_PAGAMENTO.map((s) => ({ value: s, label: STATUS_PAGAMENTO_LABEL[s] }))

interface CobrancasPageProps {
  search: CobrancaSearch
  onSearchChange: (patch: Partial<CobrancaSearch>) => void
}

/** Controle de cobranças: parcelas de boleto e pix parcelado das OS, com filtros, somas por status, troca de status, gráfico e impressão. */
export function CobrancasPage({ search, onSearchChange }: CobrancasPageProps) {
  const { page = 1, tipo = 'BOLETO', os, nf, nfs, cliente, placa, status, ano, mes } = search
  const queryClient = useQueryClient()
  const canEdit = usePermission(PERMISSIONS.COBRANCAS_EDITAR)
  const canVerOs = usePermission(PERMISSIONS.ORDENS_SERVICO_VER)
  const [hoje] = useState(() => hojeSP())
  const [chartOpen, setChartOpen] = useState(false)
  const filtros = { tipo, os, nf, nfs, cliente, placa, status, ano, mes: ano ? mes : undefined }
  const list = useQuery(cobrancasListQuery({ ...filtros, page, pageSize: PAGE_SIZE }))
  const { setStatus } = useCobrancaMutations()

  const goToPage = useCallback((p: number) => onSearchChange({ page: p > 1 ? p : undefined }), [onSearchChange])
  useClampPage(list.data?.meta, page, goToPage)

  const toggle = useCallback(
    async (c: Cobranca) => {
      const next = c.status === 'PAGO' ? 'PENDENTE' : 'PAGO'
      try {
        await setStatus.mutateAsync({ pagamentoId: c.pagamentoId, status: next })
        toast.success(next === 'PAGO' ? 'Parcela marcada como paga!' : 'Parcela marcada como pendente.')
      } catch (err) {
        toast.error(getErrorMessage(err))
      }
    },
    [setStatus],
  )

  const statusButton = useCallback(
    (c: Cobranca, grow = false) =>
      canEdit && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={grow ? 'flex-1' : undefined}
          title={c.status === 'PAGO' ? 'Marcar como pendente' : 'Marcar como pago'}
          aria-label={`Marcar OS #${c.osCodigo} parcela ${c.parcelaNumero}/${c.parcelaTotal} como ${c.status === 'PAGO' ? 'pendente' : 'paga'}`}
          disabled={setStatus.isPending && setStatus.variables?.pagamentoId === c.pagamentoId}
          onClick={() => void toggle(c)}
        >
          <Repeat aria-hidden="true" />
          {c.status === 'PAGO' ? 'Pendente' : 'Pago'}
        </Button>
      ),
    [canEdit, setStatus.isPending, setStatus.variables, toggle],
  )

  const columns = useMemo<ColumnDef<Cobranca>[]>(
    () => [
      {
        accessorKey: 'osNumero',
        header: 'Nº OS',
        cell: ({ row }) => (
          <OsLink numero={row.original.osNumero} codigo={row.original.osCodigo} canVerOs={canVerOs} className="font-semibold hover:underline" />
        ),
      },
      { id: 'cliente', header: 'Cliente', cell: ({ row }) => <span className="block max-w-40 truncate">{row.original.cliente.nome}</span> },
      { accessorKey: 'nf', header: 'NF', cell: ({ getValue }) => getValue<string | null>() || '—' },
      { accessorKey: 'nfs', header: 'NFS', cell: ({ getValue }) => getValue<string | null>() || '—' },
      { accessorKey: 'placa', header: 'Placa', cell: ({ getValue }) => <span className="font-mono text-sm">{getValue<string | null>() ? formatPlaca(getValue<string>()) : '—'}</span> },
      { accessorKey: 'modelo', header: 'Modelo', cell: ({ getValue }) => <span className="text-muted-foreground">{getValue<string | null>() || '—'}</span> },
      { accessorKey: 'dataOs', header: 'Data OS', cell: ({ getValue }) => <span className="tabular-nums">{formatIsoDateBR(getValue<string>())}</span> },
      { id: 'parcela', header: 'Parcela', cell: ({ row }) => <span className="text-xs tabular-nums">{row.original.parcelaNumero}/{row.original.parcelaTotal}</span> },
      { accessorKey: 'vencimento', header: 'Vencimento', cell: ({ getValue }) => <span className="tabular-nums">{getValue<string | null>() ? formatIsoDateBR(getValue<string>()) : '—'}</span> },
      { accessorKey: 'valor', header: 'Valor', meta: { className: 'text-right whitespace-nowrap' }, cell: ({ getValue }) => <span className="font-medium tabular-nums">{brl(getValue<number>())}</span> },
      { accessorKey: 'status', header: 'Status', cell: ({ row }) => <StatusPagamentoBadge status={row.original.status} /> },
      ...(canEdit ? [{ id: 'acao', header: () => <span className="sr-only">Ação</span>, meta: { className: 'text-right' }, cell: ({ row }) => statusButton(row.original) } satisfies ColumnDef<Cobranca>] : []),
    ],
    [canEdit, canVerOs, statusButton],
  )

  const chip = (key: keyof CobrancaSearch, label: string, value: string | number | undefined) =>
    value !== undefined ? { key, label: `${label}: ${value}`, onRemove: () => onSearchChange({ [key]: undefined, page: undefined }) } : null
  const chips = [
    chip('os', 'OS', os),
    chip('nf', 'NF', nf),
    chip('nfs', 'NFS', nfs),
    chip('cliente', 'Cliente', cliente),
    chip('placa', 'Placa', placa),
    ano !== undefined
      ? { key: 'venc', label: `Vencimento: ${mes ? `${MESES[mes - 1]}/` : ''}${ano}`, onRemove: () => onSearchChange({ ano: undefined, mes: undefined, page: undefined }) }
      : null,
    chip('status', 'Status', status && STATUS_PAGAMENTO_LABEL[status]),
  ].filter((c) => c !== null)

  const imprimir = async () => {
    const win = window.open('', '_blank')
    if (!win) {
      toast.error('O navegador bloqueou a janela de impressão. Libere os pop-ups deste site.')
      return
    }
    try {
      // Todas as páginas do filtro (100 por vez), até MAX_PRINT_PAGES; acima disso avisa que cortou.
      const rows: Cobranca[] = []
      let totalPages = 1
      for (let p = 1; p <= Math.min(totalPages, MAX_PRINT_PAGES); p++) {
        const res = await queryClient.fetchQuery(cobrancasListQuery({ ...filtros, page: p, pageSize: 100 } satisfies ListCobrancasQuery))
        rows.push(...res.data)
        totalPages = res.meta.totalPages
      }
      if (totalPages > MAX_PRINT_PAGES) toast.warning(`A impressão mostra as primeiras ${rows.length} parcelas. Use os filtros para imprimir o restante.`)
      win.document.open()
      win.document.write(cobrancasPrintHtml(rows, tipo, chips.map((c) => c.label).join(' · '), new Date()))
      win.document.close()
    } catch (err) {
      win.close()
      toast.error(getErrorMessage(err))
    }
  }

  const resumo = list.data?.resumo
  const anoOptions = Array.from({ length: 6 }, (_, i) => String(hoje.ano + 2 - i)).map((v) => ({ value: v, label: v }))

  return (
    <PageLayout
      content="fill"
      header={
        <div className="flex flex-wrap items-center gap-3">
          {canVerOs && (
            <Button variant="ghost" size="icon" asChild>
              <Link to="/ordens-servico" aria-label="Voltar para ordens de serviço">
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <PageHeader
              eyebrow="Financeiro · Cobranças"
              title="Controle de Cobranças"
              leading={<ChoiceTabs label="Tipo de cobrança" options={TABS} value={tipo} onChange={(t) => onSearchChange({ tipo: t === 'BOLETO' ? undefined : t, page: undefined })} />}
              actions={
                <>
                  <Button type="button" variant="outline" onClick={() => setChartOpen(true)}>
                    <BarChart3 aria-hidden="true" />
                    <span className="max-sm:sr-only">Gráfico</span>
                  </Button>
                  <Button type="button" variant="outline" onClick={() => void imprimir()}>
                    <Printer aria-hidden="true" />
                    <span className="max-sm:sr-only">Imprimir</span>
                  </Button>
                  <FilterSheet<FilterDraft>
                    values={{ os: os ?? '', nf: nf ?? '', nfs: nfs ?? '', cliente: cliente ?? '', placa: placa ?? '', ano: ano ? String(ano) : '', mes: mes ? String(mes) : '', status: status ?? '' }}
                    emptyValues={EMPTY}
                    activeCount={chips.length}
                    onApply={(v) =>
                      onSearchChange({
                        os: v.os.replace(/[^\d-]/g, '') || undefined,
                        nf: v.nf.trim() || undefined,
                        nfs: v.nfs.trim() || undefined,
                        cliente: v.cliente.trim() || undefined,
                        placa: v.placa.replace('-', '').trim().toUpperCase() || undefined,
                        ano: v.ano ? Number(v.ano) : undefined,
                        mes: v.ano && v.mes ? Number(v.mes) : undefined,
                        status: (v.status || undefined) as CobrancaSearch['status'],
                        page: undefined,
                      })
                    }
                  >
                    <div className="grid grid-cols-2 gap-4">
                      <TextInput<FilterDraft> name="os" label="Nº OS" placeholder="Ex.: 2026-0042" format={(x) => x.replace(/[^\d-]/g, '').slice(0, 12)} />
                      <TextInput<FilterDraft> name="placa" label="Placa" placeholder="Ex.: ABC-1234" maxLength={8} format={(x) => x.toUpperCase()} />
                      <TextInput<FilterDraft> name="nf" label="NF" placeholder="Número NF" maxLength={30} />
                      <TextInput<FilterDraft> name="nfs" label="NFS" placeholder="Número NFS" maxLength={30} />
                    </div>
                    <TextInput<FilterDraft> name="cliente" label="Cliente" placeholder="Nome do cliente" maxLength={100} />
                    <div className="grid grid-cols-2 gap-4">
                      <Select<FilterDraft> name="ano" label="Ano (vencimento)" options={anoOptions} clearable placeholder="Todos" />
                      <Select<FilterDraft> name="mes" label="Mês (vencimento)" options={MES_OPTIONS} clearable placeholder="Todos" />
                    </div>
                    <Select<FilterDraft> name="status" label="Status" options={STATUS_OPTIONS} clearable placeholder="Todos" />
                  </FilterSheet>
                </>
              }
            />
          </div>
        </div>
      }
      toolbar={
        <div className="grid gap-3">
          <FilterChips chips={chips} />
          {resumo && (
            <div className="flex flex-wrap gap-2 text-sm" aria-label="Somas por status">
              <span className="border-warning/40 bg-warning/10 text-warning rounded-full border px-3 py-1 font-medium tabular-nums">Pendente: {brl(resumo.pendente)}</span>
              <span className="border-danger/40 bg-danger/10 text-danger rounded-full border px-3 py-1 font-medium tabular-nums">Vencido: {brl(resumo.vencido)}</span>
              <span className="border-success/40 bg-success/10 text-success rounded-full border px-3 py-1 font-medium tabular-nums">Pago: {brl(resumo.pago)}</span>
            </div>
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
        getRowId={(c) => c.pagamentoId}
        renderCard={(c) => (
          <div className="grid gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="grid min-w-0">
                <OsLink numero={c.osNumero} codigo={c.osCodigo} canVerOs={canVerOs} className="font-semibold" />
                <span className="text-muted-foreground truncate text-sm">{c.cliente.nome}</span>
              </div>
              <StatusPagamentoBadge status={c.status} />
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              <span className="font-semibold tabular-nums">{brl(c.valor)}</span>
              <span className="tabular-nums">Venc. {c.vencimento ? formatIsoDateBR(c.vencimento) : '—'}</span>
              <span className="text-muted-foreground tabular-nums">Parcela {c.parcelaNumero}/{c.parcelaTotal}</span>
              <span className="text-muted-foreground truncate">{[c.placa && formatPlaca(c.placa), c.modelo].filter(Boolean).join(' · ') || '—'}</span>
              <span className="text-muted-foreground col-span-2">NF {c.nf ?? '—'} / NFS {c.nfs ?? '—'}</span>
            </div>
            {canEdit && <div className="flex">{statusButton(c, true)}</div>}
          </div>
        )}
        emptyText={tipo === 'BOLETO' ? 'Nenhum boleto encontrado.' : 'Nenhum PIX encontrado.'}
      />
      {chartOpen && <CobrancaChartDialog open onOpenChange={setChartOpen} tipo={tipo} anoInicial={ano ?? hoje.ano} />}
    </PageLayout>
  )
}

/** Nº da OS: link para o detalhe só com ordens_servico.ver. */
function OsLink({ numero, codigo, canVerOs, className }: { numero: number; codigo: string; canVerOs: boolean; className?: string }) {
  if (!canVerOs) return <span className={className}>#{codigo}</span>
  return (
    <Link to="/ordens-servico/$numero" params={{ numero }} className={className}>
      #{codigo}
    </Link>
  )
}
