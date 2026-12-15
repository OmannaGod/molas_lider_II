import { type CepLookup, type CnpjLookup, cepLookupSchema, cnpjLookupSchema, onlyDigits } from '@molas/shared'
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
