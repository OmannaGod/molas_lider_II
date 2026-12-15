import type { TipoCobranca } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { FilterSelect, MOBILE_SHEET } from '@/components/data'
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getErrorMessage } from '@/lib/api'
import { MESES_CURTOS, abreviarBRL, brl } from '@/features/ordens-servico/os-format'
import { cn } from '@/lib/utils'
import { hojeSP } from '@/features/ordens-servico/os-search'
import { cobrancasGraficoQuery } from './cobrancas-api'

const config = {
  pago: { label: 'Pago', color: 'var(--color-success)' },
  pendente: { label: 'Pendente', color: 'var(--color-warning)' },
  vencido: { label: 'Vencido', color: 'var(--color-danger)' },
} satisfies ChartConfig

interface CobrancaChartDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tipo: TipoCobranca
  anoInicial: number
}

/** Barras empilhadas por mês de vencimento: pago, pendente e vencido. */
export function CobrancaChartDialog({ open, onOpenChange, tipo, anoInicial }: CobrancaChartDialogProps) {
  const [anoAtual] = useState(() => hojeSP().ano)
  const [ano, setAno] = useState(anoInicial)
  const chart = useQuery({ ...cobrancasGraficoQuery(ano, tipo), enabled: open })
  const anos = Array.from({ length: 6 }, (_, i) => String(anoAtual + 2 - i)).map((y) => ({ value: y, label: y }))
  const rows = (chart.data ?? []).map((m) => ({ ...m, mes: MESES_CURTOS[m.mes - 1] }))
  const soma = (k: 'pago' | 'pendente' | 'vencido') => rows.reduce((s, r) => s + r[k], 0)
  const titulo = tipo === 'BOLETO' ? 'Boletos' : 'PIX'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('scrollbar-none sm:max-w-4xl md:max-h-[92dvh] md:overflow-y-auto', MOBILE_SHEET)}>
        <DialogHeader className="flex-row items-center justify-between gap-3 pr-8 text-left max-md:px-4 max-md:pt-5 max-md:pr-12 max-md:pb-3">
          <DialogTitle>
            {titulo} por mês — {ano}
          </DialogTitle>
          <DialogDescription className="sr-only">Pago, pendente e vencido por mês de vencimento.</DialogDescription>
          <FilterSelect label="Ano" allLabel={String(ano)} options={anos} value={String(ano)} onChange={(v) => v && setAno(Number(v))} className="w-24" />
        </DialogHeader>
        <div className="grid gap-4 max-md:px-4 max-md:pb-5">
          {chart.isError ? (
            <div role="alert" className="grid justify-items-center gap-3 py-16 text-center text-sm">
              <p>{getErrorMessage(chart.error)}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void chart.refetch()}>
                Tentar de novo
              </Button>
            </div>
          ) : chart.data ? (
            <>
              <div className="flex flex-wrap gap-2 text-sm">
                <Total label="Pago" value={soma('pago')} className="border-success/40 bg-success/10 text-success" />
                <Total label="Pendente" value={soma('pendente')} className="border-warning/40 bg-warning/10 text-warning" />
                <Total label="Vencido" value={soma('vencido')} className="border-danger/40 bg-danger/10 text-danger" />
              </div>
              <ChartContainer config={config} className="aspect-auto h-64 w-full md:h-80">
                <BarChart data={rows} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="20%">
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} interval={0} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} width={64} fontSize={11} tickFormatter={(v: number) => abreviarBRL(v)} />
                  <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent valueFormatter={brl} />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="pago" stackId="a" fill="var(--color-pago)" />
                  <Bar dataKey="pendente" stackId="a" fill="var(--color-pendente)" />
                  <Bar dataKey="vencido" stackId="a" fill="var(--color-vencido)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </>
          ) : (
            <Skeleton className="h-64 w-full md:h-80" />
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Total({ label, value, className }: { label: string; value: number; className: string }) {
  return (
    <span className={cn('rounded-full border px-3 py-1 font-medium tabular-nums', className)}>
      {label}: {brl(value)}
    </span>
  )
}
