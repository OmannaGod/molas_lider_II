const DEV_API_URL = 'http://localhost:3333'

/**
 * URL base da API. Vazio = mesma origem (produção: o proxy manda /api para a API).
 * Sem a variável: localhost:3333 em dev; mesma origem no build de produção.
 */
export function resolveApiUrl(raw: string | undefined, dev: boolean): string {
  if (raw === undefined) return dev ? DEV_API_URL : ''
  return raw.trim().replace(/\/+$/, '')
}

/** Variáveis de ambiente do front (definidas em apps/web/.env — ver .env.example). */
export const env = {
  apiUrl: resolveApiUrl(import.meta.env.VITE_API_URL, import.meta.env.DEV),
}
