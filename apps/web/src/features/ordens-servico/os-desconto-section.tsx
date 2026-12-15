import { type OsDetail, type TipoDesconto, round2 } from '@molas/shared'
import { decimalToDigits, digitsToDecimal, maskBRL } from '@/lib/money'
import { parseDecimalBR, percentOfCents, toCents } from '@/lib/number'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { brl } from './os-format'
import { SectionCard } from './os-ui'

interface OsDescontoSectionProps {
  os: OsDetail
  onSave: (input: { tipo: TipoDesconto; valor: number }) => Promise<unknown>
  onRemove: () => Promise<unknown>
}

/** Valor inicial do campo: no modo % recalcula o percentual sobre o total atual (a API guarda o R$). */
function inicial(os: OsDetail): string {
  if (!os.desconto) return ''
  if (os.descontoTipo === 'PERCENTUAL' && os.totalGeral > 0) return String(round2((os.desconto / os.totalGeral) * 100)).replace('.', ',')
  return maskBRL(decimalToDigits(os.desconto.toFixed(2)))
}

/** Desconto em % ou R$ (a API grava o R$ final sobre o total atual). */
export function OsDescontoSection({ os, onSave, onRemove }: OsDescontoSectionProps) {
  const [tipo, setTipo] = useState<TipoDesconto>(os.descontoTipo ?? 'PERCENTUAL')
  const [texto, setTexto] = useState(() => inicial(os))
  const [saving, setSaving] = useState(false)
  // R$: máscara de moeda (dígitos = centavos, como o CurrencyInput); %: vírgula ou ponto decimal.
  const valor = tipo === 'VALOR' ? Number(digitsToDecimal(texto) || 'NaN') : parseDecimalBR(texto)
  const valido = !Number.isNaN(valor) && valor > 0 && (tipo !== 'PERCENTUAL' || valor <= 100)
  const previa = tipo === 'PERCENTUAL' && valido ? percentOfCents(toCents(os.totalGeral), valor) / 100 : null

  const act = async (fn: () => Promise<unknown>, ok: string, erro?: string) => {
    setSaving(true)
    try {
      await fn()
      toast.success(ok)
    } catch (err) {
      toast.error(erro ?? getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard
      title="Desconto"
      badge={
        os.desconto > 0 && (
          <span className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 tabular-nums">− {brl(os.desconto)}</span>
        )
      }
    >
      <form
        className="flex flex-wrap items-end gap-3 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (valido) void act(() => onSave({ tipo, valor }), 'Desconto salvo!', 'Erro ao salvar desconto.')
        }}
      >
        <div role="radiogroup" aria-label="Tipo de desconto" className="flex h-10 shrink-0 overflow-hidden rounded-lg border">
          {(['PERCENTUAL', 'VALOR'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              onClick={() => {
                if (t !== tipo) setTexto('')
                setTipo(t)
              }}
              className={cn('px-4 text-sm font-medium transition-colors not-first:border-l', tipo === t ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground hover:bg-muted')}
            >
              {t === 'PERCENTUAL' ? '%' : 'R$'}
            </button>
          ))}
        </div>
        <Input
          aria-label={tipo === 'PERCENTUAL' ? 'Desconto em %' : 'Desconto em R$'}
          inputMode="decimal"
          className="h-10 w-36 max-md:min-w-32 max-md:flex-1"
          placeholder={tipo === 'PERCENTUAL' ? 'Ex: 10' : 'Ex: 50,00'}
          value={texto}
          onChange={(e) => setTexto(tipo === 'VALOR' ? maskBRL(e.target.value) : e.target.value.replace(/[^\d.,]/g, ''))}
        />
        {previa !== null && (
          <div className="bg-muted/50 flex h-10 shrink-0 items-center rounded-lg border px-3 text-sm text-neutral-600">
            = <span className="ml-1 font-semibold text-neutral-800 tabular-nums">{brl(previa)}</span>
          </div>
        )}
        <Button type="submit" className="h-10 shrink-0" disabled={!valido || saving}>
          {saving ? 'Salvando...' : 'Salvar'}
        </Button>
        {os.desconto > 0 && (
          <Button
            type="button"
            variant="outline"
            className="text-muted-foreground h-10 shrink-0"
            disabled={saving}
            onClick={() =>
              void act(
                async () => {
                  await onRemove()
                  setTexto('')
                },
                'Desconto removido.',
                'Erro ao remover desconto.',
              )
            }
          >
            Remover
          </Button>
        )}
        {tipo === 'PERCENTUAL' && valor > 100 && <p className="text-destructive w-full text-sm">Percentual máximo é 100.</p>}
      </form>
    </SectionCard>
  )
}
