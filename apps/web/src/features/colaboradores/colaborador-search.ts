import { z } from 'zod'
import { listSearchSchema } from '@/lib/list-search'

/** Search params do cadastro de colaboradores (?page=&search=&ativo=). Inválidos são ignorados. */
export const colaboradorSearchSchema = listSearchSchema.extend({
  ativo: z.enum(['true', 'false']).optional().catch(undefined),
})
export type ColaboradorSearch = z.infer<typeof colaboradorSearchSchema>
