import { endOfDay, startOfDay } from 'date-fns'
import { z } from 'zod'

interface DateRule {
  min?: Date
  max?: Date
  requiredMessage?: string
}

/**
 * Schema para DateInput (valor Date | null). Obrigatório; use `.nullable()` para opcional.
 * Data digitada inválida/incompleta chega como Invalid Date → "Data inválida".
 */
export function zDate({ min, max, requiredMessage = 'Informe a data' }: DateRule = {}): z.ZodType<Date, Date | null> {
  const schema = z
    .date({ error: (issue) => (issue.input == null ? requiredMessage : 'Data inválida') })
    .refine((d) => (!min || d >= startOfDay(min)) && (!max || d <= endOfDay(max)), {
      message: 'Data fora do intervalo permitido',
    })
  // Entrada aceita null (campo vazio); a validação rejeita null com requiredMessage.
  return schema as unknown as z.ZodType<Date, Date | null>
}
