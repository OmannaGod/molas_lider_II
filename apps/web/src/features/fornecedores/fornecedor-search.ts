import { z } from 'zod'
import { listSearchSchema } from '@/lib/list-search'

/** Search params do cadastro de fornecedores (?page=&search=&cidade=). Inválidos são ignorados. */
export const fornecedorSearchSchema = listSearchSchema.extend({
  cidade: z.string().trim().min(1).max(100).optional().catch(undefined),
})
export type FornecedorSearch = z.infer<typeof fornecedorSearchSchema>
