import { apiErrorSchema } from '@molas/shared'
import axios, { type AxiosInstance, isAxiosError } from 'axios'
import { env } from '@/lib/env'

declare module 'axios' {
  interface AxiosRequestConfig {
    /** Não dispara o redirecionamento global para /login em caso de 401. */
    skipAuthRedirect?: boolean
  }
}

/** Erro normalizado de qualquer chamada à API (formato do backend: { error: { code, message, details } }). */
export class HttpError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor({ status, code, message, details }: { status: number; code: string; message: string; details?: unknown }) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.code = code
    this.details = details
  }
}

const NETWORK_MESSAGE = 'Não foi possível conectar ao servidor. Verifique sua conexão.'
const GENERIC_MESSAGE = 'Algo deu errado. Tente novamente.'

export function toHttpError(err: unknown): HttpError {
  if (err instanceof HttpError) return err
  if (isAxiosError(err)) {
    if (!err.response) return new HttpError({ status: 0, code: 'NETWORK_ERROR', message: NETWORK_MESSAGE })
    const parsed = apiErrorSchema.safeParse(err.response.data)
    if (parsed.success) return new HttpError({ status: err.response.status, ...parsed.data.error })
    return new HttpError({ status: err.response.status, code: 'HTTP_ERROR', message: GENERIC_MESSAGE })
  }
  return new HttpError({ status: 0, code: 'UNKNOWN', message: GENERIC_MESSAGE })
}

/** Mensagem amigável para mostrar ao usuário. */
export function getErrorMessage(err: unknown): string {
  if (err instanceof HttpError) return err.message || GENERIC_MESSAGE
  if (err instanceof Error && err.message) return err.message
  return GENERIC_MESSAGE
}

let unauthorizedHandler: (() => void) | null = null

/** Registrado pelo app (router) para levar o usuário a /login quando a sessão cai. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

export function createApi(baseURL: string): AxiosInstance {
  const instance = axios.create({ baseURL, withCredentials: true })
  instance.interceptors.response.use(undefined, (err: unknown) => {
    const httpError = toHttpError(err)
    if (httpError.status === 401 && !(isAxiosError(err) && err.config?.skipAuthRedirect)) unauthorizedHandler?.()
    return Promise.reject(httpError)
  })
  return instance
}

export const api = createApi(env.apiUrl)
