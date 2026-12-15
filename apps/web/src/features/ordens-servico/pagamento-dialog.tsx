import { zodResolver } from '@hookform/resolvers/zod'
import { type CreatePagamentoInput, TIPOS_PAGAMENTO, type TipoPagamento, parcelasValores, valorLiquido } from '@molas/shared'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { FormDialog } from '@/components/data'
import { CurrencyInput, DateInput, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { toIsoDate } from '@/lib/date'
import { parseDecimalBR } from '@/lib/number'
import { cn } from '@/lib/utils'
import { TIPO_PAGAMENTO_LABEL, brl, fromDecimal } from './os-format'

const MAX_PARCELAS = 60
const intIn = (min: number, max: number) => (v: string) => /^\d+$/.test(v) && Number(v) >= min && Number(v) <= max

const schema = z
  .object({
    tipo: z.enum(TIPOS_PAGAMENTO),
    parcelado: z.boolean(),
    parcelas: z.string(),
    parcelasCredito: z.string(),
    taxa: z.string(),
    valor: z.string().refine((v) => fromDecimal(v) > 0, 'Informe o valor.'),
    vencimentos: z.array(z.date({ error: 'Data inválida' }).nullable()),
  })
  .superRefine((v, ctx) => {
    const parcelado = v.tipo === 'BOLETO' || (v.tipo === 'PIX' && v.parcelado)
    if (parcelado && !intIn(1, MAX_PARCELAS)(v.parcelas)) ctx.addIssue({ code: 'custom', path: ['parcelas'], message: `De 1 a ${MAX_PARCELAS} parcelas` })
    if (v.tipo === 'CREDITO' && !intIn(1, 24)(v.parcelasCredito)) ctx.addIssue({ code: 'custom', path: ['parcelasCredito'], message: 'De 1 a 24 parcelas' })
    if (v.tipo === 'DEBITO' || v.tipo === 'CREDITO') {
      const t = parseDecimalBR(v.taxa)
      if (Number.isNaN(t) || t < 0 || t > 100) ctx.addIssue({ code: 'custom', path: ['taxa'], message: 'Informe a taxa percentual.' })
    }
  })
type Values = z.input<typeof schema>
const resolver = zodResolver(schema)

interface PagamentoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (input: CreatePagamentoInput) => Promise<void>
}

export function PagamentoDialog(props: PagamentoDialogProps) {
  if (!props.open) return null
  return <PagamentoForm {...props} />
}

const EMPTY: Values = { tipo: 'PIX', parcelado: false, parcelas: '2', parcelasCredito: '1', taxa: '', valor: '', vencimentos: [null, null] }

/** Lançar pagamento: forma, parcelas (PIX parcelado/boleto, com vencimentos), taxa (débito/crédito) e valor. */
function PagamentoForm({ open, onOpenChange, onSubmit }: PagamentoDialogProps) {
  const form = useForm<Values>({ resolver, defaultValues: EMPTY })
  const [tipo, parcelado, parcelasTxt, taxaTxt, valorTxt] = useWatch({ control: form.control, name: ['tipo', 'parcelado', 'parcelas', 'taxa', 'valor'] })
  const comParcelas = tipo === 'BOLETO' || (tipo === 'PIX' && parcelado)
  const comTaxa = tipo === 'DEBITO' || tipo === 'CREDITO'
  const n = intIn(1, MAX_PARCELAS)(parcelasTxt) ? Number(parcelasTxt) : 0
  const valor = fromDecimal(valorTxt)
  const taxa = parseDecimalBR(taxaTxt)

  const setTipo = (t: TipoPagamento) => {
    form.reset({ ...EMPTY, tipo: t, valor: form.getValues('valor'), taxa: '' })
  }
  // Um campo de vencimento por parcela.
  useEffect(() => {
    const atual = form.getValues('vencimentos')
    if (atual.length !== n) form.setValue('vencimentos', Array.from({ length: n }, (_, i) => atual[i] ?? null))
  }, [n, form])

  const previewParcelas = (() => {
    if (!(valor > 0) || !comParcelas || n < 2 || Math.round(valor * 100) < n) return null
    const p = parcelasValores(valor, n)
    return `${n - 1}x ${brl(p[0]!)} + 1x ${brl(p[n - 1]!)}`
  })()
  const previewLiquido = comTaxa && valor > 0 && !Number.isNaN(taxa) && taxa > 0 ? brl(valorLiquido(valor, taxa)) : null
  const segClass = (on: boolean) => cn('flex-1 text-sm font-medium transition-colors not-first:border-l', on ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted')

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Adicionar Pagamento"
      description="Forma de pagamento, parcelas, taxa e valor."
      submitLabel="Adicionar"
      form={form}
      onSubmit={(v) =>
        onSubmit({
          tipo: v.tipo,
          valor: fromDecimal(v.valor),
          ...(v.tipo === 'PIX' ? { parcelado: v.parcelado } : {}),
          ...(comParcelas ? { parcelas: Number(v.parcelas), vencimentos: v.vencimentos.map((d) => (d ? toIsoDate(d) : null)) } : {}),
          ...(comTaxa ? { taxaPercentual: parseDecimalBR(v.taxa) } : {}),
          ...(v.tipo === 'CREDITO' ? { parcelasCredito: Number(v.parcelasCredito) } : {}),
        })
      }
    >
      <div role="radiogroup" aria-label="Tipo" className="grid gap-1.5">
        <span className="text-sm leading-none font-medium">Tipo</span>
        <div className="grid grid-cols-3 gap-1.5">
          {TIPOS_PAGAMENTO.map((t) => (
            <Button
              key={t}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              variant={tipo === t ? 'default' : 'outline'}
              onClick={() => setTipo(t)}
              className={cn('h-10 text-xs md:h-9', tipo !== t && 'text-muted-foreground')}
            >
              {TIPO_PAGAMENTO_LABEL[t]}
            </Button>
          ))}
        </div>
      </div>

      {tipo === 'PIX' && (
        <div role="radiogroup" aria-label="Forma do PIX" className="flex h-10 overflow-hidden rounded-lg border md:h-9">
          {[false, true].map((p) => (
            <button key={String(p)} type="button" role="radio" aria-checked={parcelado === p} className={segClass(parcelado === p)} onClick={() => form.setValue('parcelado', p)}>
              {p ? 'Parcelado' : 'À Vista'}
            </button>
          ))}
        </div>
      )}

      {comParcelas && <TextInput<Values> name="parcelas" label="Nº de Parcelas" inputMode="numeric" format={(v) => v.replace(/\D/g, '').slice(0, 2)} />}
      {comTaxa && <TextInput<Values> name="taxa" label="Taxa da Maquininha (%)" inputMode="decimal" placeholder="Ex: 2.5" />}
      {tipo === 'CREDITO' && <TextInput<Values> name="parcelasCredito" label="Nº de Parcelas" inputMode="numeric" format={(v) => v.replace(/\D/g, '').slice(0, 2)} />}
      <CurrencyInput<Values> name="valor" label={comParcelas ? 'Valor Total' : 'Valor'} required placeholder="0,00" />

      {previewParcelas && (
        <p role="status" className="bg-muted/50 rounded-lg border px-3 py-2 text-xs text-neutral-600 tabular-nums">
          {previewParcelas}
        </p>
      )}
      {previewLiquido && (
        <p role="status" className="bg-muted/50 flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
          <span className="text-neutral-500">Valor líquido ({taxaTxt}% taxa):</span>
          <span className="font-semibold text-neutral-800 tabular-nums">{previewLiquido}</span>
        </p>
      )}

      {comParcelas && n > 0 && (
        <div className="grid gap-2">
          <span className="text-sm leading-none font-medium">Vencimentos</span>
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-xs text-neutral-400">Parcela {i + 1}</span>
              <div className="min-w-0 flex-1">
                <DateInput<Values> name={`vencimentos.${i}`} label={`Vencimento da parcela ${i + 1}`} hideLabel />
              </div>
            </div>
          ))}
        </div>
      )}
    </FormDialog>
  )
}
