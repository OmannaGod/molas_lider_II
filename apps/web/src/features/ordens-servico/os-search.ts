import { TIPOS_OS } from '@molas/shared'
import { z } from 'zod'

/**
 * Search params da lista de OS. Sem `data` e sem `ano`, a lista usa o mês atual (padrão do postomolas).
 * `clienteNome` só serve para o chip do filtro.
 */
export const osSearchSchema = z.object({
  tipo: z.enum(TIPOS_OS).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  ano: z.number().int().min(2000).max(2100).optional().catch(undefined),
  mes: z.number().int().min(1).max(12).optional().catch(undefined),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().catch(undefined),
  placa: z.string().trim().min(1).max(10).optional().catch(undefined),
  clienteId: z.string().min(1).optional().catch(undefined),
  clienteNome: z.string().min(1).max(150).optional().catch(undefined),
})
export type OsSearch = z.infer<typeof osSearchSchema>

/** Período efetivo: data exata tem prioridade; senão ano/mês (padrão: mês atual). */
export function periodo(search: OsSearch, hoje = new Date()): { data?: string; ano?: number; mes?: number } {
  if (search.data) return { data: search.data }
  if (search.ano) return { ano: search.ano, mes: search.mes }
  return { ano: hoje.getFullYear(), mes: hoje.getMonth() + 1 }
}
