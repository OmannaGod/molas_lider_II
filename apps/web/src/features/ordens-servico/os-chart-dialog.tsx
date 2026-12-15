import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { useRef } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { MOBILE_SHEET } from '@/components/data'
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { osGraficoQuery } from './os-api'
import { MESES, abreviarBRL, brl } from './os-format'

// Cores do postomolas (paleta do Tailwind).
const COR = {
  emerald: 'var(--color-emerald-500)',
  blue: 'var(--color-blue-300)',
  amber: 'var(--color-amber-500)',
  orange: 'var(--color-orange-500)',
}

const totalConfig = {
  totalComDesconto: { label: 'Total c/ Desconto', color: COR.emerald },
  desconto: { label: 'Desconto', color: COR.blue },
} satisfies ChartConfig

const SERIES = [
  { key: 'totalServicos', titulo: 'Mão de Obra (Serviços)', label: 'Mão de Obra', color: COR.emerald, zeros: true },
  { key: 'totalMateriais', titulo: 'Materiais', label: 'Materiais', color: COR.amber, zeros: true },
  { key: 'totalSolda', titulo: 'Serviços de Solda', label: 'Solda', color: COR.orange, zeros: false },
] as const

const MARGIN = { top: 25, right: 12, left: 0, bottom: 4 }
const valueLabel = { fontSize: 10, fill: 'var(--color-neutral-600)' }

interface OsChartDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Ano dos filtros da lista. */
  ano: number
}

/** "Controle de OS — {ano}" (igual ao postomolas): total geral (c/ desconto + bruto), mão de obra, materiais e solda por mês. */
export function OsChartDialog({ open, onOpenChange, ano }: OsChartDialogProps) {
  const chart = useQuery({ ...osGraficoQuery(ano), enabled: open })
  const contentRef = useRef<HTMLDivElement>(null)
  const rows = (chart.data ?? []).filter((m) => m.totalOs > 0).map((m) => ({ ...m, mes: MESES[m.mes - 1], totalBruto: m.totalComDesconto + m.desconto }))

  const imprimir = () => {
    const content = contentRef.current
    if (!content) return
    const win = window.open('', '_blank')
    if (!win) {
      toast.error('O navegador bloqueou a janela de impressão. Libere os pop-ups deste site.')
      return
    }
    win.document.write(
      `<!DOCTYPE html><html><head><title>Gráfico — Ordens de Serviço ${ano}</title><style>body{font-family:sans-serif;padding:24px;color:#171717}*{box-sizing:border-box}svg text{font-family:sans-serif}</style></head><body>${content.innerHTML}</body></html>`,
    )
    win.document.close()
    win.focus()
    setTimeout(() => {
      win.print()
      win.close()
    }, 300)
  }

  const vazio = (
    <div className="bg-muted/40 flex h-[180px] items-center justify-center rounded-lg border">
      <p className="text-sm text-neutral-400">Nenhum dado para o período.</p>
    </div>
  )
  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} />
      <XAxis dataKey="mes" tickLine={false} axisLine={false} tickMargin={8} fontSize={11} />
      <YAxis tickLine={false} axisLine={false} width={60} fontSize={11} tickFormatter={(v: number) => abreviarBRL(v)} />
      <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<ChartTooltipContent valueFormatter={brl} />} />
    </>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('scrollbar-none sm:max-w-4xl md:max-h-[92dvh] md:overflow-y-auto', MOBILE_SHEET)}>
        <DialogHeader className="flex-row items-center justify-between gap-3 pr-8 text-left max-md:px-4 max-md:pt-5 max-md:pr-12 max-md:pb-3">
          <DialogTitle>Controle de OS — {ano}</DialogTitle>
          <DialogDescription className="sr-only">Totais das ordens de serviço por mês do ano.</DialogDescription>
          <Button type="button" variant="outline" size="icon" className="size-10 md:size-8" title="Imprimir" aria-label="Imprimir gráfico" onClick={imprimir}>
            <Printer aria-hidden="true" />
          </Button>
        </DialogHeader>
        <div ref={contentRef} className="flex flex-col gap-6 max-md:px-4 max-md:pb-5">
          {chart.isError ? (
            <div role="alert" className="grid justify-items-center gap-3 py-16 text-center text-sm">
              <p>{getErrorMessage(chart.error)}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void chart.refetch()}>
                Tentar de novo
              </Button>
            </div>
          ) : !chart.data ? (
            <p className="py-16 text-center text-sm text-neutral-400">Carregando gráficos...</p>
          ) : (
            <>
              <section aria-label={`Total Geral por mês — ${ano}`}>
                <div className="mb-3 flex items-center justify-between max-md:flex-wrap max-md:gap-2">
                  <p className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">Total Geral por mês — {ano}</p>
                  <div className="flex items-center gap-4 max-md:flex-wrap max-md:gap-x-4 max-md:gap-y-1">
                    <Legenda cor={COR.emerald}>Total c/ Desconto</Legenda>
                    <Legenda cor={COR.blue}>Total Bruto (label no topo)</Legenda>
                  </div>
                </div>
                {rows.length === 0 ? (
                  vazio
                ) : (
                  <ChartContainer config={totalConfig} className="aspect-auto h-[200px] w-full">
                    <BarChart data={rows} margin={MARGIN}>
                      {axes}
                      <Bar dataKey="totalComDesconto" stackId="total" fill="var(--color-totalComDesconto)">
                        <LabelList dataKey="totalComDesconto" position="insideTop" formatter={(v: unknown) => brl(Number(v))} style={{ fontSize: 10, fill: '#fff', fontWeight: 600 }} />
                      </Bar>
                      <Bar dataKey="desconto" stackId="total" fill="var(--color-desconto)" radius={[4, 4, 0, 0]}>
                        <LabelList dataKey="totalBruto" position="top" formatter={(v: unknown) => brl(Number(v))} style={valueLabel} />
                      </Bar>
                    </BarChart>
                  </ChartContainer>
                )}
              </section>
              {SERIES.map((s) => (
                <section key={s.key} aria-label={`${s.titulo} por mês — ${ano}`}>
                  <p className="mb-3 text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                    {s.titulo} por mês — {ano}
                  </p>
                  {rows.length === 0 ? (
                    vazio
                  ) : (
                    <ChartContainer config={{ [s.key]: { label: s.label, color: s.color } }} className="aspect-auto h-[200px] w-full">
                      <BarChart data={rows} margin={MARGIN}>
                        {axes}
                        <Bar dataKey={s.key} fill={`var(--color-${s.key})`} radius={[4, 4, 0, 0]}>
                          <LabelList dataKey={s.key} position="top" formatter={(v: unknown) => (s.zeros || Number(v) > 0 ? brl(Number(v)) : '')} style={valueLabel} />
                        </Bar>
                      </BarChart>
                    </ChartContainer>
                  )}
                </section>
              ))}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function Legenda({ cor, children }: { cor: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-xs text-neutral-500">
      <span className="inline-block size-3 rounded-sm" style={{ background: cor }} />
      {children}
    </span>
  )
}
