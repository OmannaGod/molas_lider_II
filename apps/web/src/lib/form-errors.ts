import { HttpError, getErrorMessage } from '@/lib/api'

type SetError = (name: never, error: { type: string; message: string }) => void

interface ApplyOptions {
  /** Campos do formulário que podem receber `details[].path` de VALIDATION_ERROR. */
  fields?: string[]
  /** Códigos de erro da API que pertencem a um campo (ex.: { EMAIL_IN_USE: 'email' }). */
  codes?: Record<string, string>
}

/**
 * Leva o erro da API para o formulário: erros de campo viram `setError` e o resto
 * volta como mensagem geral (ou null se tudo foi para campos).
 */
export function applyApiError(err: unknown, setError: SetError, { fields = [], codes = {} }: ApplyOptions = {}): string | null {
  const set = setError as unknown as (name: string, error: { type: string; message: string }) => void
  if (err instanceof HttpError) {
    const field = codes[err.code]
    if (field) {
      set(field, { type: 'server', message: err.message })
      return null
    }
    if (err.code === 'VALIDATION_ERROR' && Array.isArray(err.details)) {
      const known = (err.details as Array<{ path?: unknown; message?: unknown }>).filter(
        (d) => typeof d.path === 'string' && fields.includes(d.path) && typeof d.message === 'string',
      )
      known.forEach((d) => set(d.path as string, { type: 'server', message: d.message as string }))
      if (known.length > 0 && known.length === err.details.length) return null
    }
  }
  return getErrorMessage(err)
}
