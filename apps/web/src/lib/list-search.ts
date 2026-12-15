import { z } from 'zod'

/** Search params de listagens (?page=&search=). Valores inválidos são ignorados em vez de quebrar a rota. */
export const listSearchSchema = z.object({
  page: z.number().int().min(1).optional().catch(undefined),
  search: z.string().trim().min(1).optional().catch(undefined),
})

export type ListSearch = z.infer<typeof listSearchSchema>
