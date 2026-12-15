import { CircleAlert, CircleCheck, File as FileIcon, FileArchive, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, type LucideIcon, UploadCloud, X } from 'lucide-react'
import { type DragEvent, type KeyboardEvent, createElement, useEffect, useRef, useState } from 'react'
import type { ControllerRenderProps, FieldValues, Path } from 'react-hook-form'
import { Progress } from '@/components/ui/progress'
import { matchesAccept } from '@/lib/file'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type FieldControlProps, FormField } from './form-field'
import type { BaseFieldProps } from './types'

/** Resultado de um upload concluído (o que fica no valor do formulário). */
export interface UploadedFile {
  id: string
  name: string
  size: number
  type: string
  url?: string
}

export type UploadFn = (file: File, onProgress: (percent: number) => void, signal: AbortSignal) => Promise<UploadedFile>

export interface FileInputProps<T extends FieldValues> extends BaseFieldProps<T> {
  multiple?: boolean
  /** Tipos aceitos: MIME ("application/pdf"), curinga ("image/*") ou extensão (".pdf"). */
  accept?: string[]
  /** Tamanho máximo por arquivo, em bytes. */
  maxSize?: number
  /** Quantidade máxima de arquivos (modo múltiplo). */
  maxFiles?: number
  /** Faz o upload. Sem ele, o valor do campo é File[]; com ele, UploadedFile[]. */
  onUpload?: UploadFn
}

type FileValue = File | UploadedFile

interface Item {
  key: string
  name: string
  size: number
  type: string
  status: 'uploading' | 'done' | 'error'
  progress: number
  error?: string
  result?: FileValue
  previewUrl?: string
  controller?: AbortController
}

/**
 * Anexos: arrastar e soltar ou clique, único ou múltiplo, limite de tamanho/tipo/quantidade,
 * preview de imagem, progresso de upload e erro por arquivo. Valor: sempre um array.
 */
export function FileInput<T extends FieldValues>({
  multiple,
  accept,
  maxSize,
  maxFiles,
  onUpload,
  ...fieldProps
}: FileInputProps<T>) {
  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => (
        <FileField
          field={field}
          control={control}
          multiple={multiple}
          accept={accept}
          maxSize={maxSize}
          maxFiles={maxFiles}
          onUpload={onUpload}
        />
      )}
    />
  )
}

const errorMessage = (err: unknown) => (err instanceof Error && err.message ? err.message : 'Falha ao enviar o arquivo')

let keySeq = 0
const nextKey = () => `file-${++keySeq}`

function itemFromValue(v: FileValue): Item {
  return { key: nextKey(), name: v.name, size: v.size, type: v.type, status: 'done', progress: 100, result: v }
}

const valueOf = (items: Item[]) => items.filter((i) => i.status === 'done' && i.result).map((i) => i.result!)

interface FileFieldProps<T extends FieldValues> extends Pick<FileInputProps<T>, 'multiple' | 'accept' | 'maxSize' | 'maxFiles' | 'onUpload'> {
  field: ControllerRenderProps<T, Path<T>>
  control: FieldControlProps
}

function FileField<T extends FieldValues>({ field, control, multiple, accept, maxSize, maxFiles, onUpload }: FileFieldProps<T>) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [items, setItems] = useState<Item[]>(() => ((field.value ?? []) as FileValue[]).map(itemFromValue))
  const itemsRef = useRef(items)
  const [dragging, setDragging] = useState(false)
  const disabled = control.disabled

  // Libera previews e cancela uploads ao desmontar.
  useEffect(
    () => () =>
      itemsRef.current.forEach((i) => {
        if (i.previewUrl) URL.revokeObjectURL(i.previewUrl)
        i.controller?.abort()
      }),
    [],
  )

  const commit = (update: (prev: Item[]) => Item[]) => {
    const prev = itemsRef.current
    const next = update(prev)
    itemsRef.current = next
    setItems(next)
    const before = valueOf(prev)
    const after = valueOf(next)
    if (before.length !== after.length || before.some((v, i) => v !== after[i])) field.onChange(after)
  }

  const patch = (key: string, changes: Partial<Item>) =>
    commit((prev) => prev.map((i) => (i.key === key ? { ...i, ...changes } : i)))

  const release = (item: Item) => {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
    item.controller?.abort()
  }

  const remove = (key: string) => {
    const item = itemsRef.current.find((i) => i.key === key)
    if (item) release(item)
    commit((prev) => prev.filter((i) => i.key !== key))
  }

  const startUpload = (item: Item, file: File) => {
    if (!onUpload) return
    const controller = item.controller!
    onUpload(file, (p) => patch(item.key, { progress: Math.max(0, Math.min(100, p)) }), controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) patch(item.key, { status: 'done', progress: 100, result, controller: undefined })
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) patch(item.key, { status: 'error', error: errorMessage(err), controller: undefined })
      })
  }

  const addFiles = (fileList: FileList | File[]) => {
    if (disabled) return
    const files = Array.from(fileList)
    if (!files.length) return
    const selected = multiple ? files : files.slice(0, 1)
    if (!multiple) itemsRef.current.forEach(release)

    let accepted = multiple ? itemsRef.current.filter((i) => i.status !== 'error').length : 0
    const created: Array<{ item: Item; file: File }> = selected.map((file) => {
      const base = { key: nextKey(), name: file.name, size: file.size, type: file.type, progress: 0 }
      let error: string | undefined
      if (accept?.length && !matchesAccept(file, accept)) error = 'Tipo de arquivo não permitido'
      else if (maxSize !== undefined && file.size > maxSize) error = `Arquivo maior que ${formatBytes(maxSize)}`
      else if (multiple && maxFiles !== undefined && accepted >= maxFiles)
        error = `Limite de ${maxFiles} arquivo${maxFiles > 1 ? 's' : ''} atingido`
      if (error) return { file, item: { ...base, status: 'error', error } }
      accepted++
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined
      const item: Item = onUpload
        ? { ...base, previewUrl, status: 'uploading', controller: new AbortController() }
        : { ...base, previewUrl, status: 'done', progress: 100, result: file }
      return { file, item }
    })

    commit((prev) => [...(multiple ? prev : []), ...created.map((c) => c.item)])
    created.forEach(({ item, file }) => item.status === 'uploading' && startUpload(item, file))
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    addFiles(e.dataTransfer.files)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      inputRef.current?.click()
    }
  }

  const hints = [
    accept?.length && `Tipos: ${accept.join(', ')}`,
    maxSize !== undefined && `até ${formatBytes(maxSize)} por arquivo`,
    multiple && maxFiles !== undefined && `máx. ${maxFiles} arquivo${maxFiles > 1 ? 's' : ''}`,
  ].filter(Boolean)

  return (
    <div className="grid gap-3">
      <div
        data-testid="file-dropzone"
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        aria-describedby={control['aria-describedby']}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={onKeyDown}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'border-input hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-ring/50 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-6 text-center transition-colors outline-none focus-visible:ring-[3px]',
          dragging && 'border-primary bg-accent/60',
          control['aria-invalid'] && 'border-destructive',
          disabled && 'pointer-events-none opacity-50',
        )}
      >
        <UploadCloud className="text-primary size-8" aria-hidden="true" />
        <p className="text-sm">
          <span className="text-primary font-medium">Clique para escolher</span> ou arraste{' '}
          {multiple ? 'os arquivos' : 'o arquivo'} aqui
        </p>
        {hints.length > 0 && <p className="text-muted-foreground text-xs">{hints.join(' · ')}</p>}
      </div>
      <input
        ref={(el) => {
          inputRef.current = el
          field.ref(el)
        }}
        type="file"
        className="sr-only"
        tabIndex={-1}
        id={control.id}
        name={field.name}
        aria-invalid={control['aria-invalid']}
        aria-describedby={control['aria-describedby']}
        disabled={disabled}
        multiple={multiple}
        accept={accept?.join(',')}
        onBlur={field.onBlur}
        onChange={(e) => {
          if (e.target.files) addFiles(e.target.files)
          e.target.value = ''
        }}
      />
      {items.length > 0 && (
        <ul className="grid gap-2" aria-label="Arquivos">
          {items.map((item) => (
            <FileRow key={item.key} item={item} disabled={disabled} onRemove={() => remove(item.key)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function iconFor(type: string, name: string): LucideIcon {
  if (type.startsWith('image/')) return FileImage
  if (type.startsWith('video/')) return FileVideo
  if (type.startsWith('audio/')) return FileAudio
  if (type === 'application/pdf' || /\.(pdf|docx?|txt)$/i.test(name)) return FileText
  if (/sheet|excel|csv/.test(type) || /\.(xlsx?|csv)$/i.test(name)) return FileSpreadsheet
  if (/zip|rar|7z|tar|gzip/.test(type) || /\.(zip|rar|7z|tar|gz)$/i.test(name)) return FileArchive
  return FileIcon
}

function FileTypeIcon({ type, name }: { type: string; name: string }) {
  return createElement(iconFor(type, name), { className: 'text-muted-foreground size-5', 'aria-hidden': true })
}

function FileRow({ item, disabled, onRemove }: { item: Item; disabled?: boolean; onRemove: () => void }) {
  const imageSrc = item.previewUrl ?? (item.result && 'url' in item.result && item.type.startsWith('image/') ? item.result.url : undefined)
  return (
    <li
      className={cn(
        'bg-card flex items-center gap-3 rounded-lg border p-2.5',
        item.status === 'error' && 'border-destructive/60 bg-destructive/5',
      )}
    >
      <div className="bg-muted flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-md">
        {imageSrc ? (
          <img src={imageSrc} alt="" className="size-full object-cover" />
        ) : (
          <FileTypeIcon type={item.type} name={item.name} />
        )}
      </div>
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{item.name}</span>
          {item.status === 'done' && <CircleCheck className="size-4 shrink-0 text-emerald-600" aria-label="Enviado" />}
          {item.status === 'error' && <CircleAlert className="text-destructive size-4 shrink-0" aria-hidden="true" />}
        </div>
        <span className="text-muted-foreground text-xs">{formatBytes(item.size)}</span>
        {item.status === 'uploading' && (
          <Progress value={item.progress} aria-label={`Enviando ${item.name}`} className="h-1.5" />
        )}
        {item.status === 'error' && (
          <span role="alert" className="text-destructive text-xs font-medium">
            {item.error}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remover ${item.name}`}
        className="text-muted-foreground hover:text-foreground hover:bg-accent rounded-md p-1.5 disabled:opacity-50"
      >
        <X className="size-4" />
      </button>
    </li>
  )
}
