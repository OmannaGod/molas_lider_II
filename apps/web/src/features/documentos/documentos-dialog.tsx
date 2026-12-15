import type { Documento } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, CircleAlert, Download, Eye, FolderOpen, Loader2, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { DataPagination, FilterSelect, MOBILE_SHEET } from '@/components/data'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { FileKindIcon } from '@/features/attachments/file-kind-icon'
import { getErrorMessage } from '@/lib/api'
import { formatIsoDateBR } from '@/lib/date'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { DocumentoUploadForm } from './documento-upload-form'
import { type DocEscopoPath, docTiposQuery, documentoUrl, documentosQuery, useDocumentoMutations } from './documentos-api'
import { TiposPanel } from './tipos-panel'

export interface DocumentosDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  escopo: DocEscopoPath
  dono: { id: string; nome: string }
  /** <modulo>.editar: tipos e envio. */
  canEdit: boolean
  /** <modulo>.excluir: excluir tipos e documentos. */
  canDelete: boolean
  /** Só clientes: aberto pelo detalhe da OS — lista só os documentos dessa OS (dá para ver todos) e já vincula os novos. */
  osNumero?: number
  /** Código "AAAA-NNNN" da OS (só para exibir). */
  osCodigo?: string
}

const PAGE_SIZE = 10
const VIEWABLE = /\.(pdf|png|jpe?g)$/i
const iconButton = 'text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md disabled:opacity-50'
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const MES_OPTIONS = MESES.map((label, i) => ({ value: String(i + 1), label }))
const anoAtual = new Date().getFullYear()
const ANO_OPTIONS = Array.from({ length: 10 }, (_, i) => String(anoAtual - i)).map((v) => ({ value: v, label: v }))
const DONOS: Record<DocEscopoPath, string> = { colaboradores: 'colaboradores', clientes: 'clientes' }

/** Documentos de um colaborador/cliente: tipos à esquerda, registros do tipo à direita (no mobile, um painel por vez). */
export function DocumentosDialog({ open, onOpenChange, escopo, dono, canEdit, canDelete, osNumero, osCodigo }: DocumentosDialogProps) {
  const comOs = escopo === 'clientes'
  const [soDaOs, setSoDaOs] = useState(!!osNumero)
  const tipos = useQuery({ ...docTiposQuery(escopo), enabled: open })
  const [tipoId, setTipoId] = useState<string | null>(null)
  const [painel, setPainel] = useState<'tipos' | 'docs'>('tipos')
  const [ano, setAno] = useState<number | undefined>()
  const [mes, setMes] = useState<number | undefined>()
  const [page, setPage] = useState(1)
  const [uploading, setUploading] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const { upload, remove } = useDocumentoMutations(escopo, dono.id)

  const tipo = tipos.data?.find((t) => t.id === tipoId) ?? null
  const docs = useQuery({
    ...documentosQuery(escopo, dono.id, { tipoId: tipoId ?? undefined, ano, mes: ano ? mes : undefined, osNumero: soDaOs ? osNumero : undefined, page, pageSize: PAGE_SIZE }),
    enabled: open && !!tipo,
  })

  const select = (id: string | null) => {
    setTipoId(id)
    setPage(1)
    setFormOpen(false)
    if (id) setPainel('docs')
  }

  const close = (o: boolean) => {
    if (uploading) return
    onOpenChange(o)
  }

  const total = docs.data?.meta.total ?? 0
  const voltar = (
    <Button type="button" variant="ghost" size="sm" className="-ml-2 md:hidden" onClick={() => setPainel('tipos')}>
      <ChevronLeft aria-hidden="true" />
      Tipos
    </Button>
  )

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={cn('gap-0 p-0 sm:max-w-4xl md:h-[min(42rem,90dvh)] md:grid-rows-[auto_1fr]', MOBILE_SHEET, 'max-md:h-[92dvh]')}>
        <DialogHeader className="border-b px-5 py-4 text-left max-md:px-4 max-md:pr-12">
          <DialogTitle className="truncate">Documentos — {dono.nome}</DialogTitle>
          <DialogDescription className="sr-only">Documentos por tipo: enviar, visualizar, baixar e excluir.</DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-[16rem_1fr]">
          <section aria-label="Tipos" className={cn('scrollbar-none min-h-0 overflow-y-auto border-r p-3 max-md:flex-1 max-md:border-r-0', painel !== 'tipos' && 'max-md:hidden')}>
            <TiposPanel
              escopo={escopo}
              tipos={tipos.data}
              isLoading={tipos.isPending}
              selectedId={tipoId}
              onSelect={select}
              canEdit={canEdit}
              canDelete={canDelete}
              donos={DONOS[escopo]}
            />
          </section>

          <section aria-label="Registros" className={cn('flex min-h-0 flex-col max-md:flex-1', painel !== 'docs' && 'max-md:hidden')}>
            {!tipo ? (
              <div className="text-muted-foreground flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
                {voltar}
                <FolderOpen className="size-8" aria-hidden="true" />
                <p className="text-sm">Crie ou selecione um tipo.</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3 border-b px-4 py-3">
                  {voltar}
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-medium">{tipo.nome}</h3>
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {total} {total === 1 ? 'registro' : 'registros'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 max-md:w-full">
                    {osNumero && (
                      <Button
                        type="button"
                        size="sm"
                        variant={soDaOs ? 'secondary' : 'outline'}
                        aria-pressed={soDaOs}
                        onClick={() => {
                          setSoDaOs(!soDaOs)
                          setPage(1)
                        }}
                      >
                        Só da OS #{osCodigo ?? osNumero}
                      </Button>
                    )}
                    <FilterSelect
                      label="Ano"
                      allLabel="Todos os anos"
                      options={ANO_OPTIONS}
                      value={ano ? String(ano) : undefined}
                      onChange={(v) => {
                        setAno(v ? Number(v) : undefined)
                        if (!v) setMes(undefined)
                        setPage(1)
                      }}
                      className="w-36 max-md:flex-1"
                    />
                    {ano && (
                      <FilterSelect
                        label="Mês"
                        allLabel="Todos os meses"
                        options={MES_OPTIONS}
                        value={mes ? String(mes) : undefined}
                        onChange={(v) => {
                          setMes(v ? Number(v) : undefined)
                          setPage(1)
                        }}
                        className="w-40 max-md:flex-1"
                      />
                    )}
                    {canEdit && !formOpen && (
                      <Button type="button" onClick={() => setFormOpen(true)} className="max-md:order-first max-md:w-full">
                        <Plus aria-hidden="true" />
                        Novo registro
                      </Button>
                    )}
                  </div>
                </div>

                <div className="scrollbar-none grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-4">
                  {formOpen && (
                    <DocumentoUploadForm
                      tipoId={tipo.id}
                      clienteId={comOs ? dono.id : undefined}
                      osNumero={comOs ? osNumero : undefined}
                      osCodigo={comOs ? osCodigo : undefined}
                      onCancel={() => setFormOpen(false)}
                      onSubmit={async (input, onProgress) => {
                        setUploading(true)
                        try {
                          const created = await upload.mutateAsync({ input, onProgress })
                          setFormOpen(false)
                          setPage(1)
                          toast.success(created.length === 1 ? 'Documento enviado.' : `${created.length} documentos enviados.`)
                        } finally {
                          setUploading(false)
                        }
                      }}
                    />
                  )}

                  {docs.isPending ? (
                    <ul aria-label="Carregando documentos" aria-busy="true" className="grid gap-2">
                      {[0, 1, 2].map((i) => (
                        <li key={i} className="flex items-center gap-3 rounded-lg border p-2.5">
                          <Skeleton className="size-10 rounded-md" />
                          <div className="grid flex-1 gap-1.5">
                            <Skeleton className="h-4 w-1/2" />
                            <Skeleton className="h-3 w-1/3" />
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : docs.error ? (
                    <div role="alert" className="border-destructive/30 bg-destructive/10 text-destructive flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
                      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
                      <span className="flex-1">{getErrorMessage(docs.error)}</span>
                      <Button type="button" size="sm" variant="outline" onClick={() => void docs.refetch()}>
                        Tentar de novo
                      </Button>
                    </div>
                  ) : docs.data.data.length === 0 ? (
                    <p className="text-muted-foreground py-8 text-center text-sm">{soDaOs ? `Nenhum registro da OS #${osCodigo ?? osNumero} neste tipo.` : ano ? 'Nenhum registro neste período.' : 'Nenhum registro neste tipo.'}</p>
                  ) : (
                    <ul aria-label="Documentos" className="grid gap-2">
                      {docs.data.data.map((d) => (
                        <DocumentoRow
                          key={d.id}
                          documento={d}
                          comOs={comOs}
                          url={(inline) => documentoUrl(escopo, dono.id, d.id, inline)}
                          onRemove={
                            canDelete
                              ? async () => {
                                  try {
                                    await remove.mutateAsync(d.id)
                                    toast.success('Documento excluído.')
                                  } catch (err) {
                                    toast.error(getErrorMessage(err))
                                  }
                                }
                              : undefined
                          }
                        />
                      ))}
                    </ul>
                  )}
                </div>
                {total > PAGE_SIZE && <DataPagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} className="border-t px-4 py-2" />}
              </>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function DocumentoRow({ documento: d, comOs = false, url, onRemove }: { documento: Documento; comOs?: boolean; url: (inline: boolean) => string; onRemove?: () => Promise<void> }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const remove = async () => {
    setBusy(true)
    try {
      await onRemove?.()
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }
  const info = [formatIsoDateBR(d.data), comOs && `OS ${d.osCodigo ? `#${d.osCodigo}` : '—'}`, formatBytes(d.size), d.createdBy?.name].filter(Boolean).join(' · ')
  return (
    <li className="bg-card flex items-center gap-3 rounded-lg border p-2.5">
      <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-md">
        <FileKindIcon name={d.fileName} />
      </div>
      <div className="grid min-w-0 flex-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="truncate text-sm font-medium">{d.fileName}</span>
          </TooltipTrigger>
          <TooltipContent>{d.fileName}</TooltipContent>
        </Tooltip>
        <span className="text-muted-foreground truncate text-xs">{info}</span>
        {d.observacao && <span className="text-muted-foreground truncate text-xs italic">{d.observacao}</span>}
      </div>
      {confirming ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy}
            aria-label="Confirmar exclusão"
            className="text-destructive hover:bg-destructive/10 rounded-md px-2 py-1 text-xs font-semibold"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : 'Excluir'}
          </button>
          <button type="button" onClick={() => setConfirming(false)} aria-label="Cancelar exclusão" className={iconButton}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center">
          {VIEWABLE.test(d.fileName) && (
            <a href={url(true)} target="_blank" rel="noreferrer" aria-label={`Visualizar ${d.fileName}`} title="Visualizar" className={iconButton}>
              <Eye className="size-4" />
            </a>
          )}
          <a href={url(false)} aria-label={`Baixar ${d.fileName}`} title="Baixar" className={iconButton}>
            <Download className="size-4" />
          </a>
          {onRemove && (
            <button type="button" onClick={() => setConfirming(true)} aria-label={`Excluir ${d.fileName}`} title="Excluir" className={cn(iconButton, 'hover:text-destructive')}>
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      )}
    </li>
  )
}
