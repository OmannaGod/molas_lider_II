import {
  type CepLookup,
  type CnpjLookup,
  cepLookupSchema,
  clienteLookupResponseSchema,
  cnpjLookupSchema,
  onlyDigits,
  osLookupResponseSchema,
  veiculoLookupResponseSchema,
} from '@molas/shared'
import { queryOptions } from '@tanstack/react-query'
import { HttpError, api, getErrorMessage } from '@/lib/api'

/** Consulta CNPJ na Receita (via API; clientes e fornecedores). 404 CNPJ_NOT_FOUND, 502 CNPJ_LOOKUP_FAILED, 429. */
export async function lookupCnpj(cnpj: string): Promise<CnpjLookup> {
  return cnpjLookupSchema.parse((await api.get(`/api/lookup/cnpj/${onlyDigits(cnpj)}`)).data)
}

/** Consulta CEP (via API). 404 CEP_NOT_FOUND, 502 CEP_LOOKUP_FAILED, 429. */
export async function lookupCep(cep: string): Promise<CepLookup> {
  return cepLookupSchema.parse((await api.get(`/api/lookup/cep/${onlyDigits(cep)}`)).data)
}

/** Mensagem amigável das consultas externas (a API devolve 404/502/429). */
export function lookupErrorMessage(err: unknown, what: 'CNPJ' | 'CEP'): string {
  if (err instanceof HttpError) {
    if (err.code === `${what}_NOT_FOUND`)
      return what === 'CNPJ' ? 'CNPJ não encontrado na Receita. Preencha os dados manualmente.' : 'CEP não encontrado. Preencha o endereço manualmente.'
    if (err.code === `${what}_LOOKUP_FAILED`) return `Consulta de ${what} indisponível agora. Preencha manualmente.`
  }
  return getErrorMessage(err)
}

// ---------- lookups enxutos (OS e documentos; liberados para as permissões de OS e de clientes) ----------

export const lookupKeys = {
  clientes: (q: string) => ['lookup', 'clientes', q] as const,
  veiculos: (clienteId: string) => ['lookup', 'veiculos', clienteId] as const,
  os: (clienteId: string, q: string) => ['lookup', 'os', clienteId, q] as const,
}

/** GET /api/lookup/clientes?q= (nome, razão social, documento ou placa; até 20). */
export const clientesLookupQuery = (q: string) =>
  queryOptions({
    queryKey: lookupKeys.clientes(q),
    queryFn: async () => clienteLookupResponseSchema.parse((await api.get('/api/lookup/clientes', { params: { q: q || undefined } })).data).data,
  })

/** GET /api/lookup/clientes/:id/veiculos. */
export const veiculosLookupQuery = (clienteId: string) =>
  queryOptions({
    queryKey: lookupKeys.veiculos(clienteId),
    queryFn: async () => veiculoLookupResponseSchema.parse((await api.get(`/api/lookup/clientes/${clienteId}/veiculos`)).data).data,
  })

/** GET /api/lookup/clientes/:id/ordens-servico?q= (OS e orçamentos do cliente; número contém ou placa; numero desc). */
export const osLookupQuery = (clienteId: string, q: string) =>
  queryOptions({
    queryKey: lookupKeys.os(clienteId, q),
    queryFn: async () => osLookupResponseSchema.parse((await api.get(`/api/lookup/clientes/${clienteId}/ordens-servico`, { params: { q: q || undefined } })).data).data,
  })
