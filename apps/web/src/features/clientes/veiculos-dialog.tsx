import { zodResolver } from '@hookform/resolvers/zod'
import type { Veiculo } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { Car, CircleAlert, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { MOBILE_SHEET } from '@/components/data'
import { Form, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { getErrorMessage } from '@/lib/api'
import { applyApiError } from '@/lib/form-errors'
import { formatPlaca } from '@/lib/masks'
import { cn } from '@/lib/utils'
import { useVeiculoMutations, veiculosQuery } from './clientes-api'

interface VeiculosDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cliente: { id: string; nome: string }
  /** clientes.editar: adicionar, editar e remover. Sem ela, só a lista. */
  canEdit: boolean
}

interface VeiculoFormValues {
  modelo: string
  placa: string
}

const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/
const veiculoFormSchema = z.object({
  modelo: z.string().trim().min(1, 'Obrigatório').max(60, 'Máximo de 60 caracteres'),
  placa: z
    .string()
    .trim()
    .min(1, 'Obrigatório')
    .refine((v) => PLACA.test(v.replace('-', '')), 'Placa inválida (ex.: ABC-1234 ou ABC1D23)'),
})
const resolver = zodResolver(veiculoFormSchema)
const EMPTY: VeiculoFormValues = { modelo: '', placa: '' }
const iconButton = 'text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md disabled:opacity-50'

/** Veículos do cliente (modelo + placa): lista e cadastro rápido no próprio modal. */
export function VeiculosDialog({ open, onOpenChange, cliente, canEdit }: VeiculosDialogProps) {
  const list = useQuery({ ...veiculosQuery(cliente.id), enabled: open })
  const { create, update, remove } = useVeiculoMutations(cliente.id)
  const [editing, setEditing] = useState<Veiculo | null>(null)
  const [adding, setAdding] = useState(false)

  const veiculos = list.data ?? []
  const showForm = canEdit && (adding || editing !== null)
  const closeForm = () => {
    setAdding(false)
    setEditing(null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('scrollbar-none sm:max-w-lg md:max-h-[92dvh] md:overflow-y-auto', MOBILE_SHEET)}>
        <DialogHeader className="max-md:px-4 max-md:pt-5 max-md:pr-12 max-md:pb-3 max-md:text-left">
          <DialogTitle className="truncate">Veículos — {cliente.nome}</DialogTitle>
          <DialogDescription className="sr-only">Veículos do cliente: modelo e placa.</DialogDescription>
        </DialogHeader>
        <div className="grid min-w-0 gap-4 max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto max-md:px-4 max-md:pb-5">
          <div className="flex items-center justify-between">
            <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Veículos</h3>
            {list.data && <span className="text-muted-foreground text-xs tabular-nums">{veiculos.length}</span>}
          </div>

          {list.isPending ? (
            <ul aria-label="Carregando veículos" aria-busy="true" className="grid gap-2">
              {[0, 1].map((i) => (
                <li key={i} className="flex items-center gap-3 rounded-lg border p-2.5">
                  <Skeleton className="size-10 rounded-md" />
                  <div className="grid flex-1 gap-1.5">
                    <Skeleton className="h-4 w-2/5" />
                    <Skeleton className="h-3 w-1/5" />
                  </div>
                </li>
              ))}
            </ul>
          ) : list.error ? (
            <div role="alert" className="border-destructive/30 bg-destructive/10 text-destructive flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">{getErrorMessage(list.error)}</span>
              <Button type="button" size="sm" variant="outline" onClick={() => void list.refetch()}>
                Tentar de novo
              </Button>
            </div>
          ) : veiculos.length === 0 && !showForm ? (
            <div className="grid justify-items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center">
              <span className="bg-muted text-muted-foreground grid size-11 place-items-center rounded-full">
                <Car className="size-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium">Nenhum veículo cadastrado.</p>
              {canEdit && <p className="text-muted-foreground text-xs">Use “Adicionar veículo” para cadastrar.</p>}
            </div>
          ) : (
            veiculos.length > 0 && (
              <ul aria-label="Veículos" className="grid gap-2">
                {veiculos.map((v) => (
                  <VeiculoRow
                    key={v.id}
                    veiculo={v}
                    editing={editing?.id === v.id}
                    onEdit={
                      canEdit
                        ? () => {
                            setAdding(false)
                            setEditing(v)
                          }
                        : undefined
                    }
                    onRemove={
                      canEdit
                        ? async () => {
                            try {
                              await remove.mutateAsync(v.id)
                              if (editing?.id === v.id) closeForm()
                              toast.success('Veículo removido.')
                            } catch (err) {
                              toast.error(getErrorMessage(err))
                            }
                          }
                        : undefined
                    }
                  />
                ))}
              </ul>
            )
          )}

          {showForm ? (
            <VeiculoForm
              key={editing?.id ?? 'novo'}
              veiculo={editing ?? undefined}
              onCancel={closeForm}
              onSubmit={async (input) => {
                if (editing) {
                  await update.mutateAsync({ id: editing.id, input })
                  toast.success('Veículo atualizado.')
                } else {
                  await create.mutateAsync(input)
                  toast.success('Veículo adicionado.')
                }
                closeForm()
              }}
            />
          ) : (
            canEdit &&
            !list.isPending && (
              <Button type="button" variant="outline" className="w-full" onClick={() => setAdding(true)}>
                <Plus aria-hidden="true" />
                Adicionar veículo
              </Button>
            )
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function VeiculoRow({ veiculo: v, editing, onEdit, onRemove }: { veiculo: Veiculo; editing: boolean; onEdit?: () => void; onRemove?: () => Promise<void> }) {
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
  const placa = formatPlaca(v.placa)
  return (
    <li className={cn('bg-card flex items-center gap-3 rounded-lg border p-2.5', editing && 'border-primary/60 bg-primary/5')}>
      <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-md">
        <Car className="size-5" aria-hidden="true" />
      </div>
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-sm font-medium">{v.modelo}</span>
        <span className="text-muted-foreground font-mono text-xs">{placa}</span>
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
          {onEdit && (
            <button type="button" onClick={onEdit} aria-label={`Editar ${placa}`} title="Editar" className={iconButton}>
              <Pencil className="size-4" />
            </button>
          )}
          {onRemove && (
            <button type="button" onClick={() => setConfirming(true)} aria-label={`Remover ${placa}`} title="Remover" className={cn(iconButton, 'hover:text-destructive')}>
              <Trash2 className="size-4" />
            </button>
          )}
        </div>
      )}
    </li>
  )
}

function VeiculoForm({
  veiculo,
  onCancel,
  onSubmit,
}: {
  veiculo?: Veiculo
  onCancel: () => void
  onSubmit: (input: { modelo: string; placa: string }) => Promise<void>
}) {
  const form = useForm<VeiculoFormValues>({
    resolver,
    defaultValues: veiculo ? { modelo: veiculo.modelo, placa: formatPlaca(veiculo.placa) } : EMPTY,
  })
  const [error, setError] = useState<string | null>(null)
  const pending = form.formState.isSubmitting

  const handle = async (values: VeiculoFormValues) => {
    setError(null)
    try {
      await onSubmit({ modelo: values.modelo.trim().toUpperCase(), placa: values.placa.replace('-', '') })
    } catch (err) {
      setError(applyApiError(err, form.setError as never, { fields: ['modelo', 'placa'], codes: { PLACA_IN_USE: 'placa' } }))
    }
  }

  return (
    <Form form={form} onSubmit={handle} className="bg-muted/40 grid gap-4 rounded-lg border p-3" aria-label={veiculo ? 'Editar veículo' : 'Novo veículo'}>
      <fieldset disabled={pending} className="grid min-w-0 gap-4">
        {error && (
          <div role="alert" className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-2 text-sm">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
          <TextInput<VeiculoFormValues> name="modelo" label="Modelo" required placeholder="Ex.: SCANIA R450" maxLength={60} format={(v) => v.toUpperCase()} autoFocus />
          <TextInput<VeiculoFormValues> name="placa" label="Placa" required placeholder="ABC-1234" format={formatPlaca} />
        </div>
        <div className="flex gap-2 max-md:[&>button]:flex-1 sm:justify-end">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit">
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {veiculo ? 'Salvar' : 'Adicionar'}
          </Button>
        </div>
      </fieldset>
    </Form>
  )
}
