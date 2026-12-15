import { type OsDetail, type TipoDesconto, round2 } from '@molas/shared'
import { decimalToDigits, digitsToDecimal, maskBRL } from '@/lib/money'
import { parseDecimalBR, percentOfCents, toCents } from '@/lib/number'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { brl } from './os-format'
import { Section } from './os-ui'

interface OsDescontoSectionProps {
  os: OsDetail
  canEdit: boolean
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
export function OsDescontoSection({ os, canEdit, onSave, onRemove }: OsDescontoSectionProps) {
  const [tipo, setTipo] = useState<TipoDesconto>(os.descontoTipo ?? 'PERCENTUAL')
  const [texto, setTexto] = useState(() => inicial(os))
  const [saving, setSaving] = useState(false)
  // R$: máscara de moeda (dígitos = centavos, como o CurrencyInput); %: vírgula ou ponto decimal.
  const valor = tipo === 'VALOR' ? Number(digitsToDecimal(texto) || 'NaN') : parseDecimalBR(texto)
  const valido = !Number.isNaN(valor) && valor > 0 && (tipo !== 'PERCENTUAL' || valor <= 100)
  const previa = tipo === 'PERCENTUAL' && valido ? percentOfCents(toCents(os.totalGeral), valor) / 100 : null

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setSaving(true)
    try {
      await fn()
      toast.success(ok)
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section
      title="Desconto"
      badge={os.desconto > 0 && <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning tabular-nums">− {brl(os.desconto)}</Badge>}
    >
      {canEdit ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (valido) void act(() => onSave({ tipo, valor }), 'Desconto salvo!')
          }}
        >
          <div role="radiogroup" aria-label="Tipo de desconto" className="bg-muted inline-flex rounded-lg p-1">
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
                className={cn('rounded-md px-3 py-1 text-sm font-medium', tipo === t ? 'bg-background shadow-sm' : 'text-muted-foreground')}
              >
                {t === 'PERCENTUAL' ? '%' : 'R$'}
              </button>
            ))}
          </div>
          <Input
            aria-label={tipo === 'PERCENTUAL' ? 'Desconto em %' : 'Desconto em R$'}
            inputMode="decimal"
            className="w-32"
            placeholder={tipo === 'PERCENTUAL' ? 'Ex.: 10' : 'Ex.: 50,00'}
            value={texto}
            onChange={(e) => setTexto(tipo === 'VALOR' ? maskBRL(e.target.value) : e.target.value.replace(/[^\d.,]/g, ''))}
          />
          {previa !== null && <span className="text-muted-foreground text-sm tabular-nums">= {brl(previa)}</span>}
          <Button type="submit" size="sm" disabled={!valido || saving}>
            {saving ? 'Salvando...' : 'Salvar'}
          </Button>
          {os.desconto > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={saving}
              onClick={() =>
                void act(async () => {
                  await onRemove()
                  setTexto('')
                }, 'Desconto removido.')
              }
            >
              Remover
            </Button>
          )}
          {tipo === 'PERCENTUAL' && valor > 100 && <p className="text-destructive w-full text-sm">Percentual máximo é 100.</p>}
        </form>
      ) : (
        <p className="text-muted-foreground text-sm">{os.desconto > 0 ? `Desconto de ${brl(os.desconto)}.` : 'Sem desconto.'}</p>
      )}
    </Section>
  )
}
