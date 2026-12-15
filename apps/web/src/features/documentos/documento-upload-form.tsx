import { zodResolver } from '@hookform/resolvers/zod'
import { ATTACHMENT_MAX_BYTES, attachmentKindFromFileName } from '@molas/shared'
import { CircleAlert, Loader2, Upload, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { DateInput, Form, TextInput, zDate } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { FileDropzone } from '@/features/attachments/file-dropzone'
import { FileKindIcon } from '@/features/attachments/file-kind-icon'
import { toIsoDate } from '@/lib/date'
import { applyApiError } from '@/lib/form-errors'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { OsSelect } from '@/features/ordens-servico/os-select'
import type { UploadDocumentosInput } from './documentos-api'

/** Limite da API por envio. */
export const MAX_FILES_POR_ENVIO = 10

const schema = z.object({
  data: zDate({ max: new Date() }),
  observacao: z.string().trim().max(500, 'Máximo de 500 caracteres'),
  osNumero: z.string(),
})
type Values = z.input<typeof schema>
type Output = z.output<typeof schema>
const resolver = zodResolver(schema)

function validate(file: File): string | null {
  if (!attachmentKindFromFileName(file.name)) return 'Tipo não permitido (use PDF, PNG, JPEG, XLSX ou XLSM)'
  if (file.size > ATTACHMENT_MAX_BYTES) return `Maior que ${formatBytes(ATTACHMENT_MAX_BYTES)}`
  return null
}

interface DocumentoUploadFormProps {
  tipoId: string
  /** Documentos de cliente: permite vincular uma OS desse cliente. */
  clienteId?: string
  /** OS já escolhida ao abrir (ex.: aberto pelo detalhe da OS). */
  osNumero?: number
  osCodigo?: string
  onCancel: () => void
  onSubmit: (input: UploadDocumentosInput, onProgress: (percent: number) => void) => Promise<void>
}

/** Novo registro: data, observação e um ou mais arquivos (cada arquivo vira um documento do tipo). */
export function DocumentoUploadForm({ tipoId, clienteId, osNumero, osCodigo, onCancel, onSubmit }: DocumentoUploadFormProps) {
  const [hoje] = useState(() => new Date())
  const form = useForm<Values, unknown, Output>({ resolver, defaultValues: { data: hoje, observacao: '', osNumero: osNumero ? String(osNumero) : '' } })
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const pending = form.formState.isSubmitting

  const add = (picked: File[]) => {
    const invalid = picked.map((f) => [f, validate(f)] as const).filter(([, e]) => e)
    const ok = picked.filter((f) => !validate(f))
    const next = [...files, ...ok].slice(0, MAX_FILES_POR_ENVIO)
    setFiles(next)
    if (invalid.length) setFileError(`${invalid[0]![0].name}: ${invalid[0]![1]}`)
    else if (files.length + ok.length > MAX_FILES_POR_ENVIO) setFileError(`Até ${MAX_FILES_POR_ENVIO} arquivos por envio`)
    else setFileError(null)
  }

  const handle = async (values: Output) => {
    if (files.length === 0) {
      setFileError('Escolha ao menos um arquivo')
      return
    }
    setError(null)
    setProgress(0)
    try {
      await onSubmit({ tipoId, data: toIsoDate(values.data), observacao: values.observacao.trim() || null, ...(clienteId ? { osNumero: values.osNumero ? Number(values.osNumero) : null } : {}), files }, setProgress)
    } catch (err) {
      setError(applyApiError(err, form.setError as never, { fields: ['data', 'observacao', 'osNumero'] }))
    }
  }

  return (
    <Form form={form} onSubmit={handle} aria-label="Novo registro" className="bg-muted/40 grid gap-4 rounded-lg border p-3">
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        {error && (
          <div role="alert" className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className={cn('grid gap-4', clienteId ? 'sm:grid-cols-[11rem_11rem_1fr]' : 'sm:grid-cols-[11rem_1fr]')}>
          <DateInput<Values> name="data" label="Data" required max={hoje} />
          {clienteId && <OsSelect<Values> name="osNumero" label="OS" clienteId={clienteId} codigoInicial={osNumero && osCodigo ? { numero: osNumero, codigo: osCodigo } : undefined} />}
          <TextInput<Values> name="observacao" label="Observação" placeholder="Opcional" maxLength={500} />
        </div>
        <div className="grid gap-2">
          <FileDropzone
            onFiles={add}
            label="Escolher arquivos"
            inputLabel="Anexos"
            disabled={files.length >= MAX_FILES_POR_ENVIO}
            hint={`PDF, PNG, JPEG, XLSX ou XLSM · até ${formatBytes(ATTACHMENT_MAX_BYTES)} cada · até ${MAX_FILES_POR_ENVIO} por envio`}
          />
          {fileError && (
            <p role="alert" className="text-destructive text-sm">
              {fileError}
            </p>
          )}
          {files.length > 0 && (
            <ul aria-label="Arquivos escolhidos" className="grid gap-1.5">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="bg-card flex items-center gap-2 rounded-md border px-2 py-1.5 text-sm">
                  <FileKindIcon name={f.name} />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  <span className="text-muted-foreground text-xs tabular-nums">{formatBytes(f.size)}</span>
                  <button
                    type="button"
                    aria-label={`Tirar ${f.name}`}
                    onClick={() => setFiles(files.filter((_, j) => j !== i))}
                    className="text-muted-foreground hover:text-foreground rounded p-0.5"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {pending && <Progress value={progress} aria-label="Enviando arquivos" className="h-1.5" />}
        </div>
        <div className="flex gap-2 max-md:[&>button]:flex-1 sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit">
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
            {pending ? 'Enviando...' : 'Salvar'}
          </Button>
        </div>
      </fieldset>
    </Form>
  )
}
