import { type Cobranca, type ListCobrancasQuery, type TipoCobranca, cobrancaGraficoSchema, cobrancaListResponseSchema, cobrancaSchema } from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const cobrancasKeys = {
  all: ['cobrancas'] as const,
  list: (query: ListCobrancasQuery) => ['cobrancas', 'list', query] as const,
  grafico: (ano: number, tipo: TipoCobranca) => ['cobrancas', 'grafico', ano, tipo] as const,
}

/** GET /api/cobrancas (parcelas de boleto/pix parcelado das OS de serviço) com somas por status. */
export const cobrancasListQuery = (query: ListCobrancasQuery) =>
  queryOptions({
    queryKey: cobrancasKeys.list(query),
    queryFn: async () => cobrancaListResponseSchema.parse((await api.get('/api/cobrancas', { params: query })).data),
    placeholderData: keepPreviousData,
  })

/** GET /api/cobrancas/grafico?ano&tipo (12 meses por vencimento). */
export const cobrancasGraficoQuery = (ano: number, tipo: TipoCobranca) =>
  queryOptions({
    queryKey: cobrancasKeys.grafico(ano, tipo),
    queryFn: async () => cobrancaGraficoSchema.parse((await api.get('/api/cobrancas/grafico', { params: { ano, tipo } })).data).data,
  })

/** Marcar parcela como paga/pendente (atualiza cobranças e a OS da parcela). */
export function useCobrancaMutations() {
  const queryClient = useQueryClient()
  const setStatus = useMutation({
    mutationFn: async ({ pagamentoId, status }: { pagamentoId: string; status: 'PAGO' | 'PENDENTE' }): Promise<Cobranca> =>
      cobrancaSchema.parse((await api.patch(`/api/cobrancas/${pagamentoId}`, { status })).data),
    onSuccess: (c) => {
      void queryClient.invalidateQueries({ queryKey: cobrancasKeys.all })
      void queryClient.invalidateQueries({ queryKey: ['ordens-servico', 'detail', c.osNumero] })
      void queryClient.invalidateQueries({ queryKey: ['ordens-servico', 'list'] })
    },
  })
  return { setStatus }
}
