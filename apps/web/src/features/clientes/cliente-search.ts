import { TIPOS_CLIENTE } from '@molas/shared'
import { z } from 'zod'
import { listSearchSchema } from '@/lib/list-search'

/** Search params do cadastro de clientes (?page=&search=&tipo=&cidade=). Inválidos são ignorados. */
export const clienteSearchSchema = listSearchSchema.extend({
  tipo: z.enum(TIPOS_CLIENTE).optional().catch(undefined),
  cidade: z.string().trim().min(1).max(100).optional().catch(undefined),
})
export type ClienteSearch = z.infer<typeof clienteSearchSchema>
