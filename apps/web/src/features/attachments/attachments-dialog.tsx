import { ATTACHMENT_MAX_BYTES, type Attachment, attachmentKindFromFileName } from '@molas/shared'
import { format } from 'date-fns'
import { CircleAlert, Download, Eye, Loader2, Paperclip, Trash2, X } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { MOBILE_SHEET } from '@/components/data'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { getErrorMessage } from '@/lib/api'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { FileDropzone } from './file-dropzone'
import { FileKindIcon } from './file-kind-icon'

export type AttachmentItem = Attachment

interface Pending {
  key: string
  file: File
  status: 'queued' | 'uploading' | 'error' | 'invalid'
  progress: number
  error?: string
}

export interface AttachmentsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  attachments: AttachmentItem[]
  isLoading?: boolean
  /** Máximo de arquivos neste conjunto. */
  max: number
  /** Link do arquivo; `inline` abre no navegador (PDF/imagem). */
  urlFor: (a: AttachmentItem, inline: boolean) => string
  /** Envia um arquivo (o pai recarrega a lista). */
  onUpload: (file: File, onProgress: (percent: number) => void) => Promise<void>
  onRemove: (a: AttachmentItem) => Promise<void>
  /** Só visualizar/baixar. */
  readOnly?: boolean
}

const VIEWABLE = /\.(pdf|png|jpe?g)$/i
const iconButton = 'text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md disabled:opacity-50'
let seq = 0

function validate(file: File, count: number, max: number): string | null {
  if (!attachmentKindFromFileName(file.name)) return 'Tipo não permitido (use PDF, PNG, JPEG, XLSX ou XLSM)'
  if (file.size > ATTACHMENT_MAX_BYTES) return `Maior que ${formatBytes(ATTACHMENT_MAX_BYTES)}`
  if (count >= max) return `Limite de ${max} arquivos`
  return null
}

/** Modal de arquivos: dropzone, lista em cards com visualizar/baixar/remover. Genérico: reaproveitar nos módulos com anexos. */
export function AttachmentsDialog({ open, onOpenChange, title, attachments, isLoading, max, urlFor, onUpload, onRemove, readOnly }: AttachmentsDialogProps) {
  const [pending, setPending] = useState<Pending[]>([])
  const ref = useRef(pending)
  const commit = (next: Pending[]) => {
    ref.current = next
    setPending(next)
  }
  const patch = (key: string, changes: Partial<Pending>) => commit(ref.current.map((p) => (p.key === key ? { ...p, ...changes } : p)))
  const busy = pending.some((p) => p.status === 'uploading' || p.status === 'queued')
  const used = attachments.length + pending.filter((p) => p.status === 'uploading' || p.status === 'queued').length

  const add = async (files: File[]) => {
    let count = used
    const created = files.map((file): Pending => {
      const error = validate(file, count, max)
      if (!error) count++
      return { key: `f${++seq}`, file, status: error ? 'invalid' : 'queued', progress: 0, error: error ?? undefined }
    })
    commit([...ref.current, ...created])
    for (const item of created.filter((c) => c.status === 'queued')) {
      patch(item.key, { status: 'uploading' })
      try {
        await onUpload(item.file, (progress) => patch(item.key, { progress }))
        commit(ref.current.filter((p) => p.key !== item.key))
      } catch (err) {
        patch(item.key, { status: 'error', error: getErrorMessage(err) })
      }
    }
  }

  const close = (o: boolean) => {
    if (busy) return
    if (!o) commit([])
    onOpenChange(o)
  }

  const empty = !isLoading && attachments.length === 0 && pending.length === 0

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className={cn('scrollbar-none sm:max-w-lg md:max-h-[92dvh] md:overflow-y-auto', MOBILE_SHEET)}>
        <DialogHeader className="max-md:px-4 max-md:pt-5 max-md:pr-12 max-md:pb-3 max-md:text-left">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">Arquivos anexados: visualizar, baixar, enviar e remover.</DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-4 max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:px-4 max-md:pb-5">
          {!readOnly && (
            <FileDropzone
              onFiles={(f) => void add(f)}
              label="Escolher arquivos"
              inputLabel="Adicionar arquivos"
              disabled={used >= max}
              hint={`PDF, PNG, JPEG, XLSX ou XLSM · até ${formatBytes(ATTACHMENT_MAX_BYTES)} cada · máx. ${max}`}
            />
          )}
          <div className="flex items-center justify-between">
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Arquivos</h3>
            <span className="text-muted-foreground text-xs tabular-nums">
              {attachments.length}/{max}
            </span>
          </div>
          {isLoading && (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Carregando arquivos...
            </p>
          )}
          {empty ? (
            <div className="grid justify-items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center">
              <span className="bg-muted text-muted-foreground grid size-11 place-items-center rounded-full">
                <Paperclip className="size-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">Nenhum arquivo anexado ainda.</p>
              {!readOnly && <p className="text-muted-foreground text-xs">Arraste ou clique na área acima para enviar.</p>}
            </div>
          ) : (
            <ul aria-label="Arquivos" className="grid gap-2">
              {attachments.map((a) => (
                <FileRow key={a.id} attachment={a} urlFor={urlFor} onRemove={readOnly ? undefined : () => onRemove(a)} />
              ))}
              {pending.map((p) => (
                <PendingRow key={p.key} item={p} onDismiss={() => commit(ref.current.filter((x) => x.key !== p.key))} />
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Card({ children, failed }: { children: ReactNode; failed?: boolean }) {
  return <li className={cn('bg-card flex items-center gap-3 rounded-lg border p-2.5', failed && 'border-destructive/60 bg-destructive/5')}>{children}</li>
}

function IconBox({ name }: { name: string }) {
  return (
    <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-md">
      <FileKindIcon name={name} />
    </div>
  )
}

function FileName({ name }: { name: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="truncate text-sm font-medium">{name}</span>
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  )
}

const uploadedInfo = (a: AttachmentItem) => {
  const date = a.createdAt ? new Date(a.createdAt) : null
  return [formatBytes(a.size), date && !Number.isNaN(date.getTime()) ? format(date, 'dd/MM/yyyy') : null, a.createdBy?.name].filter(Boolean).join(' · ')
}

function FileRow({ attachment: a, urlFor, onRemove }: { attachment: AttachmentItem; urlFor: AttachmentsDialogProps['urlFor']; onRemove?: () => Promise<void> }) {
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
  return (
    <Card>
      <IconBox name={a.fileName} />
      <div className="grid min-w-0 flex-1">
        <FileName name={a.fileName} />
        <span className="text-muted-foreground truncate text-xs">{uploadedInfo(a)}</span>
      </div>
      {confirming ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void remove()}
            disabled={busy}
            aria-label="Confirmar remoção"
            className="text-destructive hover:bg-destructive/10 rounded-md px-2 py-1 text-xs font-semibold"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : 'Remover'}
          </button>
          <button type="button" onClick={() => setConfirming(false)} aria-label="Cancelar remoção" className={iconButton}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center">
          {VIEWABLE.test(a.fileName) && (
            <a href={urlFor(a, true)} target="_blank" rel="noreferrer" aria-label={`Visualizar ${a.fileName}`} title="Visualizar" className={iconButton}>
              <Eye className="size-4" />
            </a>
          )}
          <a href={urlFor(a, false)} aria-label={`Baixar ${a.fileName}`} title="Baixar" className={iconButton}>
            <Download className="size-4" />
          </a>
          {onRemove && (
            <button type="button" onClick={() => setConfirming(true)} aria-label={`Remover ${a.fileName}`} title="Remover" className={cn(iconButton, 'hover:text-destructive')}>
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

function PendingRow({ item, onDismiss }: { item: Pending; onDismiss: () => void }) {
  const failed = item.status === 'error' || item.status === 'invalid'
  return (
    <Card failed={failed}>
      <IconBox name={item.file.name} />
      <div className="grid min-w-0 flex-1 gap-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{item.file.name}</span>
          {failed && <CircleAlert className="text-destructive size-4 shrink-0" aria-hidden="true" />}
        </span>
        <span className="text-muted-foreground text-xs">{formatBytes(item.file.size)}</span>
        {(item.status === 'uploading' || item.status === 'queued') && (
          <Progress value={item.progress} aria-label={`Enviando ${item.file.name}`} className="h-1.5" />
        )}
        {failed && <span className="text-destructive text-xs font-medium">{item.error}</span>}
      </div>
      {failed && (
        <button type="button" onClick={onDismiss} aria-label={`Dispensar ${item.file.name}`} className={iconButton}>
          <X className="size-4" />
        </button>
      )}
    </Card>
  )
}
