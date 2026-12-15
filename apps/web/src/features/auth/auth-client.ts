import type { LoginInput } from '@molas/shared'
import { createAuthClient } from 'better-auth/react'
import { HttpError } from '@/lib/api'
import { env } from '@/lib/env'

/** Cliente Better Auth (rotas em {VITE_API_URL}/api/auth; sem URL = mesma origem). Cookies de sessão. */
export const authClient = createAuthClient({
  // Better Auth exige URL absoluta: na mesma origem, usa a do próprio site.
  baseURL: env.apiUrl || window.location.origin,
  basePath: '/api/auth',
  fetchOptions: { credentials: 'include' },
})

interface AuthErrorLike {
  status?: number
  code?: string
  message?: string
  /** 429 vem no formato padrão da API: { error: { code, message } }. */
  error?: { code?: string; message?: string }
}

/** Header Retry-After (segundos ou data HTTP) → segundos. */
export function parseRetryAfter(value: string | null | undefined): number | undefined {
  if (!value) return undefined
  const trimmed = value.trim()
  if (/^\d+$/.test(trimmed)) return Number(trimmed)
  const date = Date.parse(trimmed)
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - Date.now()) / 1000))
}

/** "… em 3 minutos" → 180 (quando o header não chega). */
function minutesFromMessage(message: string | undefined): number | undefined {
  const match = message?.match(/(\d+)\s*minuto/i)
  return match ? Number(match[1]) * 60 : undefined
}

/** Segundos até liberar novo login (erro de 429), se conhecidos. */
export function retryAfterOf(err: unknown): number | undefined {
  if (!(err instanceof HttpError) || err.code !== 'RATE_LIMITED') return undefined
  const seconds = (err.details as { retryAfterSeconds?: unknown } | undefined)?.retryAfterSeconds
  return typeof seconds === 'number' && seconds > 0 ? seconds : undefined
}

/** Traduz erros do login (Better Auth ou formato padrão da API) para mensagens amigáveis. */
export function authErrorToHttpError(err: AuthErrorLike, retryAfterSeconds?: number): HttpError {
  const status = err.status ?? 0
  const code = err.error?.code ?? err.code
  if (status === 0)
    return new HttpError({ status, code: 'NETWORK_ERROR', message: 'Não foi possível conectar ao servidor. Verifique sua conexão.' })
  if (status === 401 || code === 'INVALID_EMAIL_OR_PASSWORD')
    return new HttpError({ status, code: code ?? 'UNAUTHORIZED', message: 'E-mail ou senha inválidos.' })
  if (status === 429) {
    const apiMessage = err.error?.message
    return new HttpError({
      status,
      code: 'RATE_LIMITED',
      message: apiMessage ?? 'Muitas tentativas. Aguarde alguns instantes e tente de novo.',
      details: { retryAfterSeconds: retryAfterSeconds ?? minutesFromMessage(apiMessage) },
    })
  }
  if (code === 'USER_INACTIVE')
    return new HttpError({ status, code, message: 'Seu usuário está inativo. Fale com o administrador.' })
  return new HttpError({ status, code: code ?? 'AUTH_ERROR', message: 'Não foi possível entrar agora. Tente novamente.' })
}

export async function signInWithEmail({ email, password }: LoginInput): Promise<void> {
  let retryAfter: number | undefined
  let result: Awaited<ReturnType<typeof authClient.signIn.email>>
  try {
    result = await authClient.signIn.email(
      { email, password },
      // Retry-After precisa de Access-Control-Expose-Headers na API para ser lido (CORS).
      { onError: (ctx) => void (retryAfter = parseRetryAfter(ctx.response.headers.get('Retry-After'))) },
    )
  } catch {
    throw authErrorToHttpError({ status: 0 })
  }
  if (result.error) throw authErrorToHttpError(result.error as AuthErrorLike, retryAfter)
}

export async function signOut(): Promise<void> {
  await authClient.signOut().catch(() => undefined)
}
