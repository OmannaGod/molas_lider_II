import { type OsDetail, type OsServico, type Pagamento, type Pendencia, PERMISSIONS } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowLeft, CheckCircle2, FolderOpen, Pencil, Printer } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog, PageLayout } from '@/components/data'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { EMPRESA } from '@/config/empresa'
import { usePermission } from '@/features/auth/use-permission'
import { DocumentosDialog } from '@/features/documentos/documentos-dialog'
import { HttpError, getErrorMessage } from '@/lib/api'
import { formatIsoDateBR } from '@/lib/date'
import { formatDocumento, formatPlaca } from '@/lib/masks'
import { toCents } from '@/lib/number'
import { ItemDialog } from './item-dialog'
import { osDetailQuery, useOsDetailMutations } from './os-api'
import { OsDescontoSection } from './os-desconto-section'
import { brl, osTitulo } from './os-format'
import { OsFormDialog } from './os-form-dialog'
import { OsItemsSection } from './os-items-section'
import { OsPagamentosSection } from './os-pagamentos-section'
import { OsPendenciasSection } from './os-pendencias-section'
import { imprimirOs } from './os-print'
import { TipoOsBadge, Section } from './os-ui'
import { PagamentoDialog } from './pagamento-dialog'
import { PendenciaDialog } from './pendencia-dialog'

type Item = Omit<OsServico, 'solda'> & { solda?: boolean }
type Kind = 'servico' | 'material'

type DialogState =
  | { type: 'edit' }
  | { type: 'item'; kind: Kind; item?: Item }
  | { type: 'remove-item'; kind: Kind; item: Item }
  | { type: 'pagamento' }
  | { type: 'remove-pagamento'; pagamento: Pagamento }
  | { type: 'pendencia'; pendencia?: Pendencia }
  | { type: 'remove-pendencia'; pendencia: Pendencia }
  | null

/** Detalhe da OS/orçamento: dados, serviços, materiais, desconto, pagamentos, pendências, totais e impressão. */
export function OsDetailPage({ numero }: { numero: number }) {
  const query = useQuery(osDetailQuery(numero))
  const os = query.data

  return (
    <PageLayout
      header={
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" size="icon" asChild>
            <Link to="/ordens-servico" aria-label="Voltar para ordens de serviço">
              <ArrowLeft aria-hidden="true" />
            </Link>
          </Button>
          {EMPRESA.brasao && <img src={EMPRESA.brasao} alt="" className="size-12 object-contain max-sm:hidden" />}
          <div className="grid min-w-0 flex-1">
            <span className="text-muted-foreground text-xs">Ordens de Serviço · Detalhes</span>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{os ? osTitulo(os.tipo, os.numero) : `OS #${numero}`}</h1>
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
  const canEdit = usePermission(PERMISSIONS.ORDENS_SERVICO_EDITAR)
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
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setConverting(false)
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canEdit && os.tipo === 'ORCAMENTO' && (
        <Button type="button" variant="outline" className="border-success/40 text-success hover:text-success" disabled={converting} onClick={() => void converter()}>
          <CheckCircle2 aria-hidden="true" />
          <span className="max-sm:sr-only">Fechar como OS</span>
        </Button>
      )}
      {canEdit && (
        <Button type="button" variant="outline" onClick={() => setEditing(true)}>
          <Pencil aria-hidden="true" />
          <span className="max-sm:sr-only">Editar</span>
        </Button>
      )}
      {canVerDocs && (
        <Button type="button" variant="outline" onClick={() => setDocsOpen(true)}>
          <FolderOpen aria-hidden="true" />
          <span className="max-sm:sr-only">Documentos</span>
        </Button>
      )}
      <Button type="button" onClick={() => !imprimirOs(os) && toast.error('O navegador bloqueou a janela de impressão. Libere os pop-ups deste site.')}>
        <Printer aria-hidden="true" />
        <span className="max-sm:sr-only">Imprimir</span>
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

function Field({ label, children, full = false }: { label: string; children: ReactNode; full?: boolean }) {
  return (
    <div className={full ? 'col-span-full grid gap-0.5' : 'grid gap-0.5'}>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm font-medium break-words">{children || '—'}</dd>
    </div>
  )
}

function OsDetailBody({ os }: { os: OsDetail }) {
  const canEdit = usePermission(PERMISSIONS.ORDENS_SERVICO_EDITAR)
  const m = useOsDetailMutations(os.numero)
  const [dialog, setDialog] = useState<DialogState>(null)
  const close = (open: boolean) => !open && setDialog(null)

  const quiet = async (fn: () => Promise<unknown>, ok?: string) => {
    try {
      await fn()
      if (ok) toast.success(ok)
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }
  const saldo = Math.max(0, toCents(os.totalComDesconto) - os.pagamentos.reduce((s, p) => s + toCents(p.valor), 0)) / 100
  const nomeItem = (k: Kind) => (k === 'servico' ? 'Serviço' : 'Material')

  return (
    <div className="grid gap-4 pb-6">
      <Section title="Dados da OS">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Nº OS">#{os.numero}</Field>
          <Field label="Data">{formatIsoDateBR(os.data)}</Field>
          <Field label="Cliente">{os.cliente.nome}</Field>
          <Field label="CPF/CNPJ">{os.cliente.documento && formatDocumento(os.cliente.documento)}</Field>
          <Field label="Funcionários" full>{os.funcionarios.map((f) => f.nomeCompleto).join(', ')}</Field>
          <Field label="Placa">{os.placa && formatPlaca(os.placa)}</Field>
          <Field label="Modelo">{os.modelo}</Field>
          <Field label="NF">{os.nf}</Field>
          <Field label="NFS">{os.nfs}</Field>
          <Field label="Vencimento">{os.vencimento && formatIsoDateBR(os.vencimento)}</Field>
        </dl>
      </Section>

      <OsItemsSection
        kind="servico"
        items={os.servicos}
        subtotal={os.totalServicos}
        canEdit={canEdit}
        onAdd={() => setDialog({ type: 'item', kind: 'servico' })}
        onEdit={(item) => setDialog({ type: 'item', kind: 'servico', item })}
        onRemove={(item) => setDialog({ type: 'remove-item', kind: 'servico', item })}
      />
      <OsItemsSection
        kind="material"
        items={os.materiais}
        subtotal={os.totalMateriais}
        canEdit={canEdit}
        onAdd={() => setDialog({ type: 'item', kind: 'material' })}
        onEdit={(item) => setDialog({ type: 'item', kind: 'material', item })}
        onRemove={(item) => setDialog({ type: 'remove-item', kind: 'material', item })}
      />
      <OsDescontoSection key={`${os.desconto}-${os.descontoTipo}`} os={os} canEdit={canEdit} onSave={m.setDesconto} onRemove={m.removeDesconto} />
      <OsPagamentosSection
        pagamentos={os.pagamentos}
        totalPago={os.totalPago}
        canEdit={canEdit}
        onAdd={() => setDialog({ type: 'pagamento' })}
        onToggleStatus={(p) => void quiet(() => m.setPagamentoStatus(p.id, p.status === 'PAGO' ? 'PENDENTE' : 'PAGO'), p.status === 'PAGO' ? 'Pagamento marcado como pendente.' : 'Pagamento marcado como pago!')}
        onRemove={(pagamento) => setDialog({ type: 'remove-pagamento', pagamento })}
      />
      <OsPendenciasSection
        pendencias={os.pendencias}
        canEdit={canEdit}
        onAdd={() => setDialog({ type: 'pendencia' })}
        onEdit={(pendencia) => setDialog({ type: 'pendencia', pendencia })}
        onToggle={(p) => void quiet(() => m.updatePendencia(p.id, { status: p.status === 'PENDENTE' ? 'REALIZADO' : 'PENDENTE' }))}
        onRemove={(pendencia) => setDialog({ type: 'remove-pendencia', pendencia })}
      />

      <section aria-label="Totais" className="bg-card ml-auto grid w-full max-w-sm gap-1.5 rounded-xl border p-4 text-sm md:p-5">
        <Total label="Subtotal serviços" value={brl(os.totalServicos)} />
        <Total label="Subtotal materiais" value={brl(os.totalMateriais)} />
        {os.desconto > 0 && <Total label="Desconto" value={`− ${brl(os.desconto)}`} className="text-warning" />}
        <div className="bg-border my-1 h-px" />
        <Total label="Total" value={brl(os.totalComDesconto)} className="text-primary text-base font-bold" />
        <Total label="Total pago" value={brl(os.totalPago)} className="text-muted-foreground" />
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
        saldo={saldo}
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
      <ConfirmDialog
        open={dialog?.type === 'remove-item' || dialog?.type === 'remove-pagamento' || dialog?.type === 'remove-pendencia'}
        onOpenChange={close}
        title={
          dialog?.type === 'remove-item'
            ? `Remover ${dialog.kind === 'servico' ? 'serviço' : 'material'}?`
            : dialog?.type === 'remove-pagamento'
              ? 'Remover pagamento?'
              : 'Remover pendência?'
        }
        description={
          dialog?.type === 'remove-item'
            ? dialog.item.descricao.toUpperCase()
            : dialog?.type === 'remove-pagamento'
              ? `Parcela ${dialog.pagamento.parcelaNumero}/${dialog.pagamento.parcelaTotal} de ${brl(dialog.pagamento.valor)}.`
              : dialog?.type === 'remove-pendencia'
                ? dialog.pendencia.descricao
                : undefined
        }
        confirmLabel="Remover"
        onConfirm={async () => {
          if (dialog?.type === 'remove-item') {
            await (dialog.kind === 'servico' ? m.removeServico(dialog.item.id) : m.removeMaterial(dialog.item.id))
            toast.success(`${nomeItem(dialog.kind)} removido.`)
          } else if (dialog?.type === 'remove-pagamento') {
            await m.removePagamento(dialog.pagamento.id)
            toast.success('Pagamento removido.')
          } else if (dialog?.type === 'remove-pendencia') {
            await m.removePendencia(dialog.pendencia.id)
            toast.success('Pendência removida.')
          }
        }}
      />
    </div>
  )
}

function Total({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex justify-between gap-4 tabular-nums ${className ?? ''}`}>
      <span>{label}</span>
      <span>{value}</span>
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
