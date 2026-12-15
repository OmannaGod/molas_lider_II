import {
  type CreateMaterialInput,
  type CreateOsInput,
  type CreatePagamentoInput,
  type CreateServicoInput,
  type DescontoInput,
  type ListOsQuery,
  type OsDetail,
  type UpdateOsInput,
  colaboradorOptionsResponseSchema,
  osDetailSchema,
  osGraficoMensalSchema,
  osListResponseSchema,
  veiculoListResponseSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const osKeys = {
  all: ['ordens-servico'] as const,
  lists: ['ordens-servico', 'list'] as const,
  list: (query: ListOsQuery) => ['ordens-servico', 'list', query] as const,
  detail: (numero: number) => ['ordens-servico', 'detail', numero] as const,
  grafico: (ano: number) => ['ordens-servico', 'grafico', ano] as const,
}

const BASE = '/api/ordens-servico'

/** GET /api/ordens-servico (aba tipo, data exata ou ano/mês, placa, cliente); traz o resumo do filtro inteiro. */
export const osListQuery = (query: ListOsQuery) =>
  queryOptions({
    queryKey: osKeys.list(query),
    queryFn: async () => osListResponseSchema.parse((await api.get(BASE, { params: query })).data),
    placeholderData: keepPreviousData,
  })

/** GET /api/ordens-servico/:numero (OS completa: itens, pagamentos, pendências). */
export const osDetailQuery = (numero: number) =>
  queryOptions({
    queryKey: osKeys.detail(numero),
    queryFn: async () => osDetailSchema.parse((await api.get(`${BASE}/${numero}`)).data),
  })

/** GET /api/ordens-servico/graficos/mensal?ano= (12 meses, só serviço). */
export const osGraficoQuery = (ano: number) =>
  queryOptions({
    queryKey: osKeys.grafico(ano),
    queryFn: async () => osGraficoMensalSchema.parse((await api.get(`${BASE}/graficos/mensal`, { params: { ano } })).data).data,
  })

/** Colaboradores ativos para a seleção de funcionários da OS. */
export const colaboradoresAtivosQuery = () =>
  queryOptions({
    queryKey: ['colaboradores', 'ativos'] as const,
    queryFn: async () => colaboradorOptionsResponseSchema.parse((await api.get('/api/colaboradores/ativos')).data).data,
    staleTime: 60_000,
  })

/** Veículos do cliente escolhido na OS. */
export const veiculosDoClienteQuery = (clienteId: string) =>
  queryOptions({
    queryKey: ['clientes', 'veiculos', clienteId] as const,
    queryFn: async () => veiculoListResponseSchema.parse((await api.get(`/api/clientes/${clienteId}/veiculos`)).data).data,
  })

/** Criar, editar cabeçalho e excluir OS (lista). */
export function useOsMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: osKeys.all })
  const create = useMutation({
    mutationFn: async (input: CreateOsInput): Promise<OsDetail> => osDetailSchema.parse((await api.post(BASE, input)).data),
    onSuccess: (os) => {
      queryClient.setQueryData(osKeys.detail(os.numero), os)
      return invalidate()
    },
  })
  const converter = useMutation({
    mutationFn: async (numero: number): Promise<OsDetail> => osDetailSchema.parse((await api.post(`${BASE}/${numero}/converter`)).data),
    onSuccess: (os) => {
      queryClient.setQueryData(osKeys.detail(os.numero), os)
      return invalidate()
    },
  })
  const remove = useMutation({
    mutationFn: async (numero: number) => {
      await api.delete(`${BASE}/${numero}`)
    },
    onSuccess: invalidate,
  })
  return { create, converter, remove }
}

/**
 * Escritas dentro de uma OS: toda resposta é a OsDetail inteira — grava no cache do detalhe e
 * invalida listas/gráficos/cobranças (totais e pagamentos mudam).
 */
export function useOsDetailMutations(numero: number) {
  const queryClient = useQueryClient()
  const url = `${BASE}/${numero}`
  const done = (os: OsDetail) => {
    queryClient.setQueryData(osKeys.detail(numero), os)
    void queryClient.invalidateQueries({ queryKey: osKeys.lists })
    void queryClient.invalidateQueries({ queryKey: ['ordens-servico', 'grafico'] })
    void queryClient.invalidateQueries({ queryKey: ['cobrancas'] })
  }
  const mutation = useMutation({
    mutationFn: async (request: () => Promise<{ data: unknown }>) => osDetailSchema.parse((await request()).data),
    onSuccess: done,
  })
  const run = (request: () => Promise<{ data: unknown }>) => mutation.mutateAsync(request)

  return {
    isPending: mutation.isPending,
    update: (input: UpdateOsInput) => run(() => api.patch(url, input)),
    converter: () => run(() => api.post(`${url}/converter`)),
    setDesconto: (input: DescontoInput) => run(() => api.put(`${url}/desconto`, input)),
    removeDesconto: () => run(() => api.delete(`${url}/desconto`)),
    addServico: (input: CreateServicoInput) => run(() => api.post(`${url}/servicos`, input)),
    updateServico: (id: string, input: Partial<CreateServicoInput>) => run(() => api.patch(`${url}/servicos/${id}`, input)),
    removeServico: (id: string) => run(() => api.delete(`${url}/servicos/${id}`)),
    addMaterial: (input: CreateMaterialInput) => run(() => api.post(`${url}/materiais`, input)),
    updateMaterial: (id: string, input: Partial<CreateMaterialInput>) => run(() => api.patch(`${url}/materiais/${id}`, input)),
    removeMaterial: (id: string) => run(() => api.delete(`${url}/materiais/${id}`)),
    addPagamento: (input: CreatePagamentoInput) => run(() => api.post(`${url}/pagamentos`, input)),
    setPagamentoStatus: (id: string, status: 'PAGO' | 'PENDENTE') => run(() => api.patch(`${url}/pagamentos/${id}`, { status })),
    removePagamento: (id: string) => run(() => api.delete(`${url}/pagamentos/${id}`)),
    addPendencia: (input: { descricao: string; dataRetorno: string }) => run(() => api.post(`${url}/pendencias`, input)),
    updatePendencia: (id: string, input: { descricao?: string; dataRetorno?: string; status?: 'PENDENTE' | 'REALIZADO' }) =>
      run(() => api.patch(`${url}/pendencias/${id}`, input)),
    removePendencia: (id: string) => run(() => api.delete(`${url}/pendencias/${id}`)),
  }
}
