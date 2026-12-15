import { STATUS_PAGAMENTO, TIPOS_COBRANCA } from '@molas/shared'
import { z } from 'zod'

const text = (max: number) => z.string().trim().min(1).max(max).optional().catch(undefined)

/** Search params de cobranças (aba, filtros por contém, vencimento ano/mês, status, página). */
export const cobrancaSearchSchema = z.object({
  tipo: z.enum(TIPOS_COBRANCA).optional().catch(undefined),
  page: z.number().int().min(1).optional().catch(undefined),
  os: z.string().regex(/^[\d-]{1,12}$/).optional().catch(undefined),
  nf: text(30),
  nfs: text(30),
  placa: text(10),
  cliente: text(100),
  status: z.enum(STATUS_PAGAMENTO).optional().catch(undefined),
  ano: z.number().int().min(2000).max(2100).optional().catch(undefined),
  mes: z.number().int().min(1).max(12).optional().catch(undefined),
})
export type CobrancaSearch = z.infer<typeof cobrancaSearchSchema>
