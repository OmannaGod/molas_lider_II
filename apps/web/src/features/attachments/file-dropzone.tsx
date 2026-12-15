import { ATTACHMENT_ACCEPT } from '@molas/shared'
import { UploadCloud } from 'lucide-react'
import { type DragEvent, type KeyboardEvent, type ReactNode, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface FileDropzoneProps {
  onFiles: (files: File[]) => void
  /** Nome acessível da área (role=button). */
  label: string
  /** Nome acessível do input de arquivo. */
  inputLabel: string
  /** Linha de ajuda (tipos e limites). */
  hint: ReactNode
  inputId?: string
  disabled?: boolean
  className?: string
}

/** Área tracejada: clicar ou arrastar arquivos. */
export function FileDropzone({ onFiles, label, inputLabel, hint, inputId, disabled, className }: FileDropzoneProps) {
  const input = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const open = () => !disabled && input.current?.click()
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    if (!disabled) onFiles(Array.from(e.dataTransfer.files))
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      open()
    }
  }
  return (
    <>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || undefined}
        onClick={open}
        onKeyDown={onKeyDown}
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'border-input hover:border-primary/60 hover:bg-accent/40 focus-visible:ring-ring/50 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors outline-none focus-visible:ring-[3px]',
          dragging && 'border-primary bg-accent/60',
          disabled && 'pointer-events-none opacity-50',
          className,
        )}
      >
        <UploadCloud className="text-primary size-7" aria-hidden="true" />
        <p className="text-sm">
          <span className="text-primary font-medium">Clique para escolher</span> ou arraste os arquivos aqui
        </p>
        <p className="text-muted-foreground text-xs">{hint}</p>
      </div>
      <input
        ref={input}
        id={inputId}
        type="file"
        multiple
        accept={ATTACHMENT_ACCEPT}
        aria-label={inputLabel}
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.files) onFiles(Array.from(e.target.files))
          e.target.value = ''
        }}
      />
    </>
  )
}
