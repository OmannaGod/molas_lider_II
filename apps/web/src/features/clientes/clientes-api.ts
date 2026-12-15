import {
  type CepLookup,
  type ClienteDetail,
  type CnpjLookup,
  type CreateClienteInput,
  type CreateVeiculoInput,
  type ListClientesQuery,
  type UpdateClienteInput,
  type UpdateVeiculoInput,
  type Veiculo,
  cepLookupSchema,
  clienteDetailSchema,
  clienteListResponseSchema,
  cnpjLookupSchema,
  onlyDigits,
  veiculoListResponseSchema,
  veiculoSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'

export const clientesKeys = {
  all: ['clientes'] as const,
  list: (query: ListClientesQuery) => ['clientes', 'list', query] as const,
  detail: (id: string) => ['clientes', 'detail', id] as const,
  veiculos: (id: string) => ['clientes', 'veiculos', id] as const,
}

/** GET /api/clientes (busca em nome, razão social, documento e placa; filtros tipo e cidade). */
export const clientesListQuery = (query: ListClientesQuery) =>
  queryOptions({
    queryKey: clientesKeys.list(query),
    queryFn: async () => clienteListResponseSchema.parse((await api.get('/api/clientes', { params: query })).data),
    placeholderData: keepPreviousData,
  })

/** GET /api/clientes/:id (cliente + veículos). */
export const clienteQuery = (id: string) =>
  queryOptions({
    queryKey: clientesKeys.detail(id),
    queryFn: async () => clienteDetailSchema.parse((await api.get(`/api/clientes/${id}`)).data),
    staleTime: 60_000,
  })

/** GET /api/clientes/:id/veiculos (ordem modelo, placa). */
export const veiculosQuery = (clienteId: string) =>
  queryOptions({
    queryKey: clientesKeys.veiculos(clienteId),
    queryFn: async () => veiculoListResponseSchema.parse((await api.get(`/api/clientes/${clienteId}/veiculos`)).data).data,
  })

/** Consulta CNPJ na Receita (via API). 404 CNPJ_NOT_FOUND, 502 CNPJ_LOOKUP_FAILED, 429. */
export async function lookupCnpj(cnpj: string): Promise<CnpjLookup> {
  return cnpjLookupSchema.parse((await api.get(`/api/lookup/cnpj/${onlyDigits(cnpj)}`)).data)
}

/** Consulta CEP (via API). 404 CEP_NOT_FOUND, 502 CEP_LOOKUP_FAILED, 429. */
export async function lookupCep(cep: string): Promise<CepLookup> {
  return cepLookupSchema.parse((await api.get(`/api/lookup/cep/${onlyDigits(cep)}`)).data)
}

export function useClienteMutations() {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: clientesKeys.all })
  const create = useMutation({
    mutationFn: async (input: CreateClienteInput): Promise<ClienteDetail> => clienteDetailSchema.parse((await api.post('/api/clientes', input)).data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateClienteInput }): Promise<ClienteDetail> =>
      clienteDetailSchema.parse((await api.patch(`/api/clientes/${id}`, input)).data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/clientes/${id}`)
    },
    onSuccess: invalidate,
  })
  return { create, update, remove }
}

/** Veículos de um cliente: a lista de clientes também é invalidada (contagem e busca por placa). */
export function useVeiculoMutations(clienteId: string) {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: clientesKeys.all })
  const create = useMutation({
    mutationFn: async (input: CreateVeiculoInput): Promise<Veiculo> =>
      veiculoSchema.parse((await api.post(`/api/clientes/${clienteId}/veiculos`, input)).data),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateVeiculoInput }): Promise<Veiculo> =>
      veiculoSchema.parse((await api.patch(`/api/veiculos/${id}`, input)).data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/veiculos/${id}`)
    },
    onSuccess: invalidate,
  })
  return { create, update, remove }
}
