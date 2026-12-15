import { zodResolver } from '@hookform/resolvers/zod'
import type { Pendencia } from '@molas/shared'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormDialog } from '@/components/data'
import { DateInput, TextArea, zDate } from '@/components/form'
import { fromIsoDate, toIsoDate } from '@/lib/date'

const schema = z.object({
  descricao: z.string().trim().min(1, 'Informe a descrição.').max(500, 'Máximo de 500 caracteres'),
  dataRetorno: zDate({ requiredMessage: 'Informe a data de retorno.' }),
})
type Values = z.input<typeof schema>
type Output = z.output<typeof schema>
const resolver = zodResolver(schema)

interface PendenciaDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  pendencia?: Pendencia
  onSubmit: (input: { descricao: string; dataRetorno: string }) => Promise<void>
}

export function PendenciaDialog(props: PendenciaDialogProps) {
  if (!props.open) return null
  return <PendenciaForm {...props} />
}

function PendenciaForm({ open, onOpenChange, pendencia, onSubmit }: PendenciaDialogProps) {
  const form = useForm<Values, unknown, Output>({
    resolver,
    defaultValues: { descricao: pendencia?.descricao ?? '', dataRetorno: pendencia ? fromIsoDate(pendencia.dataRetorno) : null },
  })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={pendencia ? 'Editar pendência' : 'Adicionar pendência'}
      description="Descrição e data de retorno da pendência."
      submitLabel={pendencia ? 'Salvar' : 'Adicionar'}
      form={form}
      onSubmit={(v) => onSubmit({ descricao: v.descricao.trim(), dataRetorno: toIsoDate(v.dataRetorno) })}
    >
      <TextArea<Values> name="descricao" label="Descrição" required placeholder="Ex.: Reapertar mola traseira" rows={3} maxLength={500} />
      <DateInput<Values> name="dataRetorno" label="Data de retorno" required />
    </FormDialog>
  )
}
