import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { FilterSelect, MOBILE_SHEET } from '@/components/data'
import { type ChartConfig, ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { osGraficoQuery } from './os-api'
import { hojeSP } from './os-search'
import { MESES_CURTOS, abreviarBRL, brl } from './os-format'

const totalConfig = {
  totalComDesconto: { label: 'Total c/ desconto', color: 'var(--chart-1)' },
  desconto: { label: 'Desconto', color: 'var(--chart-5)' },
} satisfies ChartConfig

const SERIES = [
  { key: 'totalServicos', label: 'Mão de obra (serviços)', color: 'var(--chart-3)' },
  { key: 'totalMateriais', label: 'Materiais', color: 'var(--chart-2)' },
  { key: 'totalSolda', label: 'Serviços de solda', color: 'var(--chart-4)' },
] as const

interface OsChartDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  anoInicial: number
}

/** Controle de OS por mês do ano (só serviço): total bruto x com desconto, mão de obra, materiais e solda. */
export function OsChartDialog({ open, onOpenChange, anoInicial }: OsChartDialogProps) {
  const [anoAtual] = useState(() => hojeSP().ano)
  const [ano, setAno] = useState(anoInicial)
  const chart = useQuery({ ...osGraficoQuery(ano), enabled: open })
  const anos = Array.from({ length: 6 }, (_, i) => String(anoAtual + 3 - i)).map((y) => ({ value: y, label: y }))
  const rows = (chart.data ?? []).map((m) => ({ ...m, mes: MESES_CURTOS[m.mes - 1] }))
  const vazio = rows.every((r) => r.totalOs === 0)
  const somaOs = rows.reduce((s, r) => s + r.totalOs, 0)
  const somaTotal = rows.reduce((s, r) => s + r.totalComDesconto, 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('scrollbar-none sm:max-w-4xl md:max-h-[92dvh] md:overflow-y-auto', MOBILE_SHEET)}>
        <DialogHeader className="flex-row items-center justify-between gap-3 pr-8 text-left max-md:px-4 max-md:pt-5 max-md:pr-12 max-md:pb-3">
          <DialogTitle>Controle de OS — {ano}</DialogTitle>
          <DialogDescription className="sr-only">Totais das ordens de serviço por mês do ano.</DialogDescription>
          <FilterSelect label="Ano" allLabel={String(ano)} options={anos} value={String(ano)} onChange={(v) => v && setAno(Number(v))} className="w-24" />
        </DialogHeader>
        <div className="grid gap-6 max-md:px-4 max-md:pb-5">
          {chart.isError ? (
            <div role="alert" className="grid justify-items-center gap-3 py-16 text-center text-sm">
              <p>{getErrorMessage(chart.error)}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void chart.refetch()}>
                Tentar de novo
              </Button>
            </div>
          ) : !chart.data ? (
            <Skeleton className="h-64 w-full md:h-80" />
          ) : vazio ? (
            <p className="text-muted-foreground py-16 text-center text-sm">Nenhuma OS em {ano}.</p>
          ) : (
            <>
              <p className="text-muted-foreground text-sm">
                {somaOs} OS · Total c/ desconto: <strong className="text-foreground tabular-nums">{brl(somaTotal)}</strong>
              </p>
              <ChartBlock title={`Total geral por mês — ${ano}`}>
                <ChartContainer config={totalConfig} className="aspect-auto h-64 w-full md:h-72">
                  <BarChart data={rows} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="20%">
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} interval={0} fontSize={12} />
                    <YAxis tickLine={false} axisLine={false} width={64} fontSize={11} tickFormatter={(v: number) => abreviarBRL(v)} />
                    <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent valueFormatter={brl} />} />
                    <ChartLegend content={<ChartLegendContent />} />
                    <Bar dataKey="totalComDesconto" stackId="a" fill="var(--color-totalComDesconto)" />
                    <Bar dataKey="desconto" stackId="a" fill="var(--color-desconto)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ChartContainer>
              </ChartBlock>
              {SERIES.map((s) => (
                <ChartBlock key={s.key} title={`${s.label} por mês — ${ano}`}>
                  <ChartContainer config={{ [s.key]: { label: s.label, color: s.color } }} className="aspect-auto h-56 w-full">
                    <BarChart data={rows} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barCategoryGap="20%">
                      <CartesianGrid vertical={false} strokeDasharray="3 3" />
                      <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} interval={0} fontSize={12} />
                      <YAxis tickLine={false} axisLine={false} width={64} fontSize={11} tickFormatter={(v: number) => abreviarBRL(v)} />
                      <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent valueFormatter={brl} />} />
                      <Bar dataKey={s.key} fill={`var(--color-${s.key})`} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ChartContainer>
                </ChartBlock>
              ))}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ChartBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  )
}
