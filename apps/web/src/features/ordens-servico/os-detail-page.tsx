import { type OsDetail, type OsServico, type Pendencia, PERMISSIONS } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check, FolderOpen, Pencil, Printer } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { PageLayout } from '@/components/data'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EMPRESA } from '@/config/empresa'
import { usePermission } from '@/features/auth/use-permission'
import { DocumentosDialog } from '@/features/documentos/documentos-dialog'
import { HttpError, getErrorMessage } from '@/lib/api'
import { formatIsoDateBR } from '@/lib/date'
import { formatDocumento, formatPlaca } from '@/lib/masks'
import { useSetPageCrumb } from '@/lib/page-crumb'
import { cn } from '@/lib/utils'
import { ItemDialog } from './item-dialog'
import { osDetailQuery, useOsDetailMutations } from './os-api'
import { OsDescontoSection } from './os-desconto-section'
import { brl, osCodigo, osTitulo } from './os-format'
import { OsFormDialog } from './os-form-dialog'
import { OsItemsSection } from './os-items-section'
import { OsPagamentosSection } from './os-pagamentos-section'
import { OsPendenciasSection } from './os-pendencias-section'
import { imprimirOs } from './os-print'
import { TipoOsBadge } from './os-ui'
import { PagamentoDialog } from './pagamento-dialog'
import { PendenciaDialog } from './pendencia-dialog'

type Item = Omit<OsServico, 'solda'> & { solda?: boolean }
type Kind = 'servico' | 'material'

type DialogState = { type: 'item'; kind: Kind; item?: Item } | { type: 'pagamento' } | { type: 'pendencia'; pendencia?: Pendencia } | null

/** Detalhe da OS/orçamento (igual ao postomolas): dados, serviços, materiais, desconto, pagamentos, pendências e totais. */
export function OsDetailPage({ numero }: { numero: number }) {
  const query = useQuery(osDetailQuery(numero))
  const os = query.data
  useSetPageCrumb(os ? osTitulo(os.tipo, osCodigo(os)) : null)

  return (
    <PageLayout
      header={
        <div className="flex items-start gap-3 max-md:flex-wrap">
          <Button variant="outline" size="icon" className="mt-1 size-10 shrink-0 md:size-8" asChild>
            <Link to="/ordens-servico" aria-label="Voltar" title="Voltar">
              <ArrowLeft aria-hidden="true" />
            </Link>
          </Button>
          {EMPRESA.brasao && <img src={EMPRESA.brasao} alt={EMPRESA.nome} className="aspect-[900/510] h-12 w-auto shrink-0 object-contain" />}
          <div className="min-w-0 flex-1">
            <p className="mb-0.5 text-xs font-semibold tracking-widest text-neutral-400 uppercase">Ordens de Serviço · Detalhes</p>
            <div className="flex items-center gap-2 max-md:flex-wrap">
              <h1 className="text-2xl font-semibold text-neutral-800">{os ? osTitulo(os.tipo, osCodigo(os)) : 'OS'}</h1>
              {os && <TipoOsBadge tipo={os.tipo} />}
            </div>
          </div>
          {os && <HeaderActions os={os} />}
        </div>
      }
    >
      {query.isPending ? (
        <DetailSkeleton />
      ) : query.isError ? (
        <div role="alert" className="grid justify-items-center gap-3 py-16 text-center">
          <p className="font-medium">{query.error instanceof HttpError && query.error.status === 404 ? 'OS não encontrada.' : getErrorMessage(query.error)}</p>
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/ordens-servico">Voltar para a lista</Link>
            </Button>
            {!(query.error instanceof HttpError && query.error.status === 404) && <Button onClick={() => query.refetch()}>Tentar de novo</Button>}
          </div>
        </div>
      ) : (
        <OsDetailBody os={query.data} />
      )}
    </PageLayout>
  )
}

function HeaderActions({ os }: { os: OsDetail }) {
  const m = useOsDetailMutations(os.numero)
  const [editing, setEditing] = useState(false)
  const [converting, setConverting] = useState(false)
  const [docsOpen, setDocsOpen] = useState(false)
  const canVerDocs = usePermission(PERMISSIONS.CLIENTES_VER)
  const canEditDocs = usePermission(PERMISSIONS.CLIENTES_EDITAR)
  const canDeleteDocs = usePermission(PERMISSIONS.CLIENTES_EXCLUIR)

  const converter = async () => {
    setConverting(true)
    try {
      await m.converter()
      toast.success('Orçamento convertido para OS!')
    } catch {
      toast.error('Erro ao converter orçamento.')
    } finally {
      setConverting(false)
    }
  }
  const icon = 'max-md:size-10 max-md:px-0'

  return (
    <div className="flex items-center gap-2 max-md:w-full">
      {os.tipo === 'ORCAMENTO' && (
        <Button
          type="button"
          variant="outline"
          title="Fechar como Ordem de Serviço"
          aria-label="Fechar como OS"
          className={cn(icon, 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:text-emerald-700')}
          disabled={converting}
          onClick={() => void converter()}
        >
          <Check aria-hidden="true" />
          <span className="max-md:hidden">Fechar como OS</span>
        </Button>
      )}
      <Button type="button" variant="outline" title="Editar OS" aria-label="Editar" className={cn(icon, 'border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary')} onClick={() => setEditing(true)}>
        <Pencil aria-hidden="true" />
        <span className="max-md:hidden">Editar</span>
      </Button>
      {canVerDocs && (
        <Button type="button" variant="outline" title="Documentos do cliente" aria-label="Documentos" className={icon} onClick={() => setDocsOpen(true)}>
          <FolderOpen aria-hidden="true" />
          <span className="max-md:hidden">Documentos</span>
        </Button>
      )}
      <Button
        type="button"
        variant="outline"
        title="Imprimir OS"
        aria-label="Imprimir"
        className={icon}
        onClick={() => !imprimirOs(os) && toast.error('O navegador bloqueou a janela de impressão. Libere os pop-ups deste site.')}
      >
        <Printer aria-hidden="true" />
        <span className="max-md:hidden">Imprimir</span>
      </Button>
      {docsOpen && (
        <DocumentosDialog
          open
          onOpenChange={setDocsOpen}
          escopo="clientes"
          dono={{ id: os.cliente.id, nome: os.cliente.nome }}
          canEdit={canEditDocs}
          canDelete={canDeleteDocs}
          osNumero={os.numero}
          osCodigo={os.codigo}
        />
      )}
      <OsFormDialog
        open={editing}
        onOpenChange={setEditing}
        os={os}
        onSubmit={async (input) => {
          const { tipo: _tipo, ...rest } = input
          await m.update(rest)
          toast.success('OS atualizada!')
        }}
      />
    </div>
  )
}

function InfoField({ label, value, full = false }: { label: string; value: string | null | undefined; full?: boolean }) {
  return (
    <div className={full ? 'col-span-2 md:col-span-3 lg:col-span-4' : undefined}>
      <dt className="mb-0.5 text-xs text-neutral-400">{label}</dt>
      <dd className="text-sm font-medium break-words text-neutral-800">{value || '—'}</dd>
    </div>
  )
}

function OsDetailBody({ os }: { os: OsDetail }) {
  const m = useOsDetailMutations(os.numero)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)

  /** Ação com toast de sucesso/erro (textos do postomolas). Não relança: a linha volta ao normal. */
  const run = async (fn: () => Promise<unknown>, ok: string | null, erro: string) => {
    try {
      await fn()
      if (ok) toast.success(ok)
    } catch {
      toast.error(erro)
    }
  }
  const nomeItem = (k: Kind) => (k === 'servico' ? 'Serviço' : 'Material')

  return (
    <div className="grid gap-4 pb-2">
      <section aria-label="Dados da OS" className="bg-card rounded-xl border p-5">
        <p className="mb-4 text-xs font-semibold tracking-wide text-neutral-400 uppercase">Dados da OS</p>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3 lg:grid-cols-4">
          <InfoField label="Nº OS" value={`#${osCodigo(os)}`} />
          <InfoField label="Data" value={formatIsoDateBR(os.data)} />
          <InfoField label="Cliente" value={os.cliente.nome} />
          <InfoField label="CPF/CNPJ" value={os.cliente.documento && formatDocumento(os.cliente.documento)} />
          <InfoField label="Funcionários" value={os.funcionarios.map((f) => f.nomeCompleto).join(', ')} full />
          <InfoField label="Placa" value={os.placa && formatPlaca(os.placa)} />
          <InfoField label="Modelo" value={os.modelo} />
          <InfoField label="NF" value={os.nf} />
          <InfoField label="NFS" value={os.nfs} />
          <InfoField label="Vencimento" value={os.vencimento && formatIsoDateBR(os.vencimento)} />
        </dl>
      </section>

      {(['servico', 'material'] as const).map((kind) => (
        <OsItemsSection
          key={kind}
          kind={kind}
          items={kind === 'servico' ? os.servicos : os.materiais}
          subtotal={kind === 'servico' ? os.totalServicos : os.totalMateriais}
          onAdd={() => setDialog({ type: 'item', kind })}
          onEdit={(item) => setDialog({ type: 'item', kind, item })}
          onRemove={(item) =>
            run(
              () => (kind === 'servico' ? m.removeServico(item.id) : m.removeMaterial(item.id)),
              `${nomeItem(kind)} removido.`,
              `Erro ao remover ${nomeItem(kind).toLowerCase()}.`,
            )
          }
        />
      ))}
      <OsDescontoSection key={`${os.desconto}-${os.descontoTipo}`} os={os} onSave={m.setDesconto} onRemove={m.removeDesconto} />
      <OsPagamentosSection
        pagamentos={os.pagamentos}
        totalPago={os.totalPago}
        onAdd={() => setDialog({ type: 'pagamento' })}
        onRemove={(p) => run(() => m.removePagamento(p.id), 'Pagamento removido.', 'Erro ao remover pagamento.')}
      />
      <OsPendenciasSection
        pendencias={os.pendencias}
        onAdd={() => setDialog({ type: 'pendencia' })}
        onEdit={(pendencia) => setDialog({ type: 'pendencia', pendencia })}
        onToggle={(p) => void run(() => m.updatePendencia(p.id, { status: p.status === 'PENDENTE' ? 'REALIZADO' : 'PENDENTE' }), null, 'Erro ao atualizar pendência.')}
        onRemove={(p) => run(() => m.removePendencia(p.id), 'Pendência removida.', 'Erro ao remover pendência.')}
      />

      <section aria-label="Totais" className="bg-card flex flex-col items-end gap-2 rounded-xl border px-5 py-4 text-sm">
        <Total label="Subtotal Serviços:" value={brl(os.totalServicos)} />
        <Total label="Subtotal Materiais:" value={brl(os.totalMateriais)} />
        {os.desconto > 0 && <Total label="Desconto:" value={`− ${brl(os.desconto)}`} tone="desconto" />}
        <div className="my-1 w-full border-t" />
        <Total label="Total:" value={brl(os.totalComDesconto)} tone="total" />
        <Total label="Total Pago:" value={brl(os.totalPago)} />
      </section>

      <ItemDialog
        open={dialog?.type === 'item'}
        onOpenChange={close}
        kind={dialog?.type === 'item' ? dialog.kind : 'servico'}
        item={dialog?.type === 'item' ? dialog.item : undefined}
        onSubmit={async (input) => {
          if (dialog?.type !== 'item') return
          const { kind, item } = dialog
          if (kind === 'servico') await (item ? m.updateServico(item.id, input) : m.addServico(input))
          else await (item ? m.updateMaterial(item.id, input) : m.addMaterial(input))
          toast.success(`${nomeItem(kind)} ${item ? 'atualizado' : 'adicionado'}!`)
        }}
      />
      <PagamentoDialog
        open={dialog?.type === 'pagamento'}
        onOpenChange={close}
        onSubmit={async (input) => {
          await m.addPagamento(input)
          toast.success('Pagamento adicionado!')
        }}
      />
      <PendenciaDialog
        open={dialog?.type === 'pendencia'}
        onOpenChange={close}
        pendencia={dialog?.type === 'pendencia' ? dialog.pendencia : undefined}
        onSubmit={async (input) => {
          if (dialog?.type !== 'pendencia') return
          await (dialog.pendencia ? m.updatePendencia(dialog.pendencia.id, input) : m.addPendencia(input))
          toast.success(dialog.pendencia ? 'Pendência atualizada!' : 'Pendência adicionada!')
        }}
      />
    </div>
  )
}

function Total({ label, value, tone }: { label: string; value: string; tone?: 'desconto' | 'total' }) {
  return (
    <div className="flex w-full items-center justify-end gap-8 max-md:justify-between max-md:gap-4">
      <span className={cn(tone === 'total' ? 'font-semibold text-neutral-800' : tone === 'desconto' ? 'text-orange-600' : 'text-neutral-500')}>{label}</span>
      <span
        className={cn(
          'w-36 text-right tabular-nums',
          tone === 'total' ? 'text-primary text-base font-bold' : tone === 'desconto' ? 'font-medium text-orange-600' : 'font-medium text-neutral-800',
        )}
      >
        {value}
      </span>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Carregando OS">
      {[0, 1, 2].map((i) => (
        <div key={i} className="grid gap-3 rounded-xl border p-5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  )
}
