import { zodResolver } from '@hookform/resolvers/zod'
import { type CreatePagamentoInput, TIPOS_PAGAMENTO, type TipoPagamento, parcelasValores, valorLiquido } from '@molas/shared'
import { useEffect } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { FormDialog } from '@/components/data'
import { CurrencyInput, DateInput, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { toIsoDate } from '@/lib/date'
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
      const t = Number(v.taxa.replace(',', '.'))
      if (v.taxa.trim() === '' || Number.isNaN(t) || t < 0 || t > 100) ctx.addIssue({ code: 'custom', path: ['taxa'], message: 'Informe a taxa percentual.' })
    }
  })
type Values = z.input<typeof schema>
const resolver = zodResolver(schema)

interface PagamentoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Total com desconto menos o que já foi lançado (só referência; não bloqueia). */
  saldo: number
  onSubmit: (input: CreatePagamentoInput) => Promise<void>
}

export function PagamentoDialog(props: PagamentoDialogProps) {
  if (!props.open) return null
  return <PagamentoForm {...props} />
}

const EMPTY: Values = { tipo: 'PIX', parcelado: false, parcelas: '2', parcelasCredito: '1', taxa: '', valor: '', vencimentos: [null, null] }

/** Lançar pagamento: forma, parcelas (PIX parcelado/boleto, com vencimentos), taxa (débito/crédito) e valor. */
function PagamentoForm({ open, onOpenChange, saldo, onSubmit }: PagamentoDialogProps) {
  const form = useForm<Values>({ resolver, defaultValues: EMPTY })
  const [tipo, parcelado, parcelasTxt, taxaTxt, valorTxt] = useWatch({ control: form.control, name: ['tipo', 'parcelado', 'parcelas', 'taxa', 'valor'] })
  const comParcelas = tipo === 'BOLETO' || (tipo === 'PIX' && parcelado)
  const comTaxa = tipo === 'DEBITO' || tipo === 'CREDITO'
  const n = intIn(1, MAX_PARCELAS)(parcelasTxt) ? Number(parcelasTxt) : 0
  const valor = fromDecimal(valorTxt)
  const taxa = Number(taxaTxt.replace(',', '.'))

  const setTipo = (t: TipoPagamento) => {
    form.reset({ ...EMPTY, tipo: t, valor: form.getValues('valor'), taxa: t === 'DEBITO' || t === 'CREDITO' ? '0' : '' })
  }
  // Um campo de vencimento por parcela.
  useEffect(() => {
    const atual = form.getValues('vencimentos')
    if (atual.length !== n) form.setValue('vencimentos', Array.from({ length: n }, (_, i) => atual[i] ?? null))
  }, [n, form])

  const preview = (() => {
    if (!(valor > 0)) return null
    if (comParcelas && n > 0 && Math.round(valor * 100) >= n) {
      const p = parcelasValores(valor, n)
      return n === 1 ? `1x ${brl(p[0]!)}` : `${n - 1}x ${brl(p[0]!)} + 1x ${brl(p[n - 1]!)}`
    }
    if (comTaxa && !Number.isNaN(taxa) && taxaTxt.trim() !== '') return `Valor líquido (${String(taxa).replace('.', ',')}% de taxa): ${brl(valorLiquido(valor, taxa))}`
    return null
  })()

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Adicionar pagamento"
      description="Forma de pagamento, parcelas, taxa e valor."
      submitLabel="Adicionar"
      form={form}
      onSubmit={(v) =>
        onSubmit({
          tipo: v.tipo,
          valor: fromDecimal(v.valor),
          ...(v.tipo === 'PIX' ? { parcelado: v.parcelado } : {}),
          ...(comParcelas ? { parcelas: Number(v.parcelas), vencimentos: v.vencimentos.map((d) => (d ? toIsoDate(d) : null)) } : {}),
          ...(comTaxa ? { taxaPercentual: Number(v.taxa.replace(',', '.')) } : {}),
          ...(v.tipo === 'CREDITO' ? { parcelasCredito: Number(v.parcelasCredito) } : {}),
        })
      }
    >
      <div role="radiogroup" aria-label="Tipo" className="grid gap-2">
        <span className="text-sm leading-none font-medium">Tipo</span>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {TIPOS_PAGAMENTO.map((t) => (
            <Button key={t} type="button" role="radio" aria-checked={tipo === t} variant={tipo === t ? 'default' : 'outline'} onClick={() => setTipo(t)} className={cn(tipo !== t && 'text-muted-foreground')}>
              {TIPO_PAGAMENTO_LABEL[t]}
            </Button>
          ))}
        </div>
      </div>

      {tipo === 'PIX' && (
        <div role="radiogroup" aria-label="Forma do PIX" className="grid grid-cols-2 gap-2">
          {[false, true].map((p) => (
            <Button key={String(p)} type="button" role="radio" aria-checked={parcelado === p} variant={parcelado === p ? 'secondary' : 'outline'} onClick={() => form.setValue('parcelado', p)}>
              {p ? 'Parcelado' : 'À vista'}
            </Button>
          ))}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <CurrencyInput<Values> name="valor" label={comParcelas ? 'Valor total' : 'Valor'} required placeholder="0,00" description={saldo > 0 ? `Saldo a lançar: ${brl(saldo)}` : undefined} />
        {comParcelas && (
          <TextInput<Values> name="parcelas" label="Nº de parcelas" inputMode="numeric" format={(v) => v.replace(/\D/g, '').slice(0, 2)} />
        )}
        {comTaxa && <TextInput<Values> name="taxa" label="Taxa da maquininha (%)" inputMode="decimal" placeholder="Ex.: 2,5" />}
        {tipo === 'CREDITO' && <TextInput<Values> name="parcelasCredito" label="Nº de parcelas" inputMode="numeric" format={(v) => v.replace(/\D/g, '').slice(0, 2)} />}
      </div>

      {preview && (
        <p role="status" className="bg-muted/60 rounded-md px-3 py-2 text-sm tabular-nums">
          {preview}
        </p>
      )}

      {comParcelas && n > 0 && (
        <fieldset className="grid min-w-0 gap-3">
          <legend className="text-muted-foreground mb-3 text-xs font-semibold tracking-wide uppercase">Vencimentos (opcional)</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: n }, (_, i) => (
              <DateInput<Values> key={i} name={`vencimentos.${i}`} label={`Parcela ${i + 1}`} />
            ))}
          </div>
        </fieldset>
      )}
    </FormDialog>
  )
}
