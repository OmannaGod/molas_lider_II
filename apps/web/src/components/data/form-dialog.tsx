import { CircleAlert, Loader2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'
import { Form } from '@/components/form'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { applyApiError } from '@/lib/form-errors'
import { cn } from '@/lib/utils'
import { MOBILE_SHEET } from './dialog-styles'


interface FormDialogProps<TIn extends FieldValues, TOut extends FieldValues> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  /** Só para leitores de tela (regra visual: sem texto sob o título). */
  description?: ReactNode
  submitLabel: string
  form: UseFormReturn<TIn, unknown, TOut>
  /** Se rejeitar, o dialog fica aberto: erros de campo vão para os campos, o resto aparece no topo. */
  onSubmit: (values: TOut) => Promise<void>
  /** Códigos da API que pertencem a um campo (ex.: { EMAIL_IN_USE: 'email' }). */
  errorCodes?: Record<string, string>
  children: ReactNode
  className?: string
}

/** Dialog com formulário: carregando, erro da API e fecha ao salvar. */
export function FormDialog<TIn extends FieldValues, TOut extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  form,
  onSubmit,
  errorCodes,
  children,
  className,
}: FormDialogProps<TIn, TOut>) {
  const [error, setError] = useState<string | null>(null)
  const pending = form.formState.isSubmitting

  const handle = async (values: TOut) => {
    setError(null)
    try {
      await onSubmit(values)
      onOpenChange(false)
    } catch (err) {
      setError(applyApiError(err, form.setError as never, { fields: Object.keys(form.getValues()), codes: errorCodes }))
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent className={cn('flex max-h-[92dvh] flex-col', className ?? 'sm:max-w-lg', MOBILE_SHEET)}>
        <DialogHeader className="max-md:px-4 max-md:pt-5 max-md:pr-12 max-md:pb-3 max-md:text-left">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription className="sr-only">{description}</DialogDescription>}
        </DialogHeader>
        <Form form={form} onSubmit={handle} className="flex min-h-0 flex-1 flex-col gap-0">
          {/* Corpo rola sem barra visível (scrollbar-none, como no jb); rodapé fica fixo embaixo */}
          <div className="scrollbar-none -mx-1 min-h-0 flex-1 overflow-y-auto px-1 max-md:mx-0 max-md:px-4">
          {/* fieldset nativo: desabilitar via prop do RHF removeria valores do envio */}
          <fieldset disabled={pending} className="grid min-w-0 gap-5">
            {error && (
              <div
                role="alert"
                className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-2 text-sm"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}
            {children}
            <DialogFooter className="bg-background sticky bottom-0 z-10 pt-1 max-md:-mx-4 max-md:flex-row max-md:border-t max-md:px-4 max-md:py-3 max-md:[&>button]:flex-1">
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancelar
                </Button>
              </DialogClose>
              <Button type="submit">
                {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
                {submitLabel}
              </Button>
            </DialogFooter>
          </fieldset>
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
