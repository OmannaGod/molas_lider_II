import { zodResolver } from '@hookform/resolvers/zod'
import type { OsServico } from '@molas/shared'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FormDialog } from '@/components/data'
import { CheckboxField, CurrencyInput, TextInput } from '@/components/form'
import { parseDecimalBR } from '@/lib/number'
import { fromDecimal, toDecimal } from './os-format'

export interface ItemInput {
  quantidade: number
  descricao: string
  valorUnitario: number
  solda?: boolean
}

const schema = z.object({
  quantidade: z
    .string()
    .trim()
    .min(1, 'Obrigatório')
    .refine((v) => /^\d+([.,]\d{1,3})?$/.test(v) && parseDecimalBR(v) > 0, 'Quantidade maior que zero, até 3 casas'),
  descricao: z.string().trim().min(1, 'Obrigatório').max(500, 'Máximo de 500 caracteres'),
  valorUnitario: z.string().refine((v) => fromDecimal(v) > 0, 'Obrigatório'),
  solda: z.boolean(),
})
type Values = z.input<typeof schema>
const resolver = zodResolver(schema)

interface ItemDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: 'servico' | 'material'
  item?: Partial<OsServico> & { id: string }
  onSubmit: (input: ItemInput) => Promise<void>
}

/** Adicionar/editar serviço ou material: quantidade (até 3 casas), valor unitário, descrição e solda (só serviço). */
export function ItemDialog(props: ItemDialogProps) {
  if (!props.open) return null
  return <ItemForm {...props} />
}

function ItemForm({ open, onOpenChange, kind, item, onSubmit }: ItemDialogProps) {
  const form = useForm<Values>({
    resolver,
    defaultValues: {
      quantidade: item?.quantidade != null ? String(item.quantidade).replace('.', ',') : '1',
      descricao: item?.descricao ?? '',
      valorUnitario: toDecimal(item?.valorUnitario),
      solda: item?.solda ?? false,
    },
  })
  const nome = kind === 'servico' ? 'Serviço' : 'Material'
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${item ? 'Editar' : 'Adicionar'} ${nome}`}
      description={`Quantidade, valor unitário e descrição do ${nome.toLowerCase()}.`}
      submitLabel={item ? 'Salvar' : 'Adicionar'}
      form={form}
      onSubmit={(v) =>
        onSubmit({
          quantidade: parseDecimalBR(v.quantidade),
          descricao: v.descricao.trim(),
          valorUnitario: fromDecimal(v.valorUnitario),
          ...(kind === 'servico' ? { solda: v.solda } : {}),
        })
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <TextInput<Values> name="quantidade" label="Quantidade" required inputMode="decimal" placeholder="1" />
        <CurrencyInput<Values> name="valorUnitario" label="Valor unitário" required placeholder="0,00" />
      </div>
      <TextInput<Values> name="descricao" label="Descrição" required placeholder="Descrição do item" maxLength={500} />
      {kind === 'servico' && <CheckboxField<Values> name="solda" label="Serviço de solda" />}
    </FormDialog>
  )
}
