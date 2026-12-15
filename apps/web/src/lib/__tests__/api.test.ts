import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { HttpError, createApi, getErrorMessage, setUnauthorizedHandler } from '@/lib/api'

function respondWith(status: number, data: unknown) {
  return (config: InternalAxiosRequestConfig) => {
    const response = { status, data, statusText: '', headers: {}, config } as AxiosResponse
    if (status >= 400) return Promise.reject(new AxiosError('fail', String(status), config, null, response))
    return Promise.resolve(response)
  }
}

describe('api client', () => {
  afterEach(() => setUnauthorizedHandler(null))

  it('usa baseURL e withCredentials', () => {
    const api = createApi('http://x:3333')
    expect(api.defaults.baseURL).toBe('http://x:3333')
    expect(api.defaults.withCredentials).toBe(true)
  })

  it('converte o erro do backend em HttpError', async () => {
    const api = createApi('http://x')
    api.defaults.adapter = respondWith(409, { error: { code: 'CONFLICT', message: 'E-mail já cadastrado', details: { f: 1 } } })
    const err = await api.get('/a').catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HttpError)
    expect(err).toMatchObject({ status: 409, code: 'CONFLICT', message: 'E-mail já cadastrado', details: { f: 1 } })
  })

  it('401 chama o handler de não autenticado', async () => {
    const handler = vi.fn<() => void>()
    setUnauthorizedHandler(handler)
    const api = createApi('http://x')
    api.defaults.adapter = respondWith(401, { error: { code: 'UNAUTHORIZED', message: 'Sessão expirada' } })
    await api.get('/a').catch(() => {})
    expect(handler).toHaveBeenCalledOnce()
  })

  it('401 com skipAuthRedirect não chama o handler', async () => {
    const handler = vi.fn<() => void>()
    setUnauthorizedHandler(handler)
    const api = createApi('http://x')
    api.defaults.adapter = respondWith(401, {})
    await api.get('/a', { skipAuthRedirect: true }).catch(() => {})
    expect(handler).not.toHaveBeenCalled()
  })

  it('erro de rede vira mensagem amigável', async () => {
    const api = createApi('http://x')
    api.defaults.adapter = (config) => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK', config))
    const err = await api.get('/a').catch((e: unknown) => e)
    expect(err).toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
    expect(getErrorMessage(err)).toBe('Não foi possível conectar ao servidor. Verifique sua conexão.')
  })

  it('getErrorMessage tem fallback para erro desconhecido', () => {
    expect(getErrorMessage('x')).toBe('Algo deu errado. Tente novamente.')
  })
})
