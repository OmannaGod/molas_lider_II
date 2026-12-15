import type { MeResponse } from '@molas/shared'
import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'
import { redirectIfAuthenticated, requireAdmin, requireAuth, requirePermission, safeRedirect } from '@/features/auth/guards'
import { HttpError, api } from '@/lib/api'

const me: MeResponse = {
  user: { id: '1', name: 'Ana', email: 'ana@molas.com' },
  group: { id: 'g1', name: 'Administrador', isSystem: true },
  role: { key: 'ADMIN', name: 'Administrador' },
  isAdmin: true,
  permissions: ['clientes.ver'],
}

const unauthorized = () => Promise.reject(new HttpError({ status: 401, code: 'UNAUTHORIZED', message: 'x' }))
const catchRedirect = async (p: Promise<unknown>) => {
  const thrown = await p.then(() => null, (e: unknown) => e)
  expect(isRedirect(thrown)).toBe(true)
  return (thrown as { options: { to?: string; href?: string; search?: Record<string, string> } }).options
}

describe('guards', () => {
  let queryClient: QueryClient
  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  })
  afterEach(() => vi.restoreAllMocks())

  it('requireAuth: sem sessão vai para /login guardando o destino', async () => {
    vi.spyOn(api, 'get').mockImplementation(unauthorized)
    const opts = await catchRedirect(requireAuth(queryClient, '/usuarios?x=1'))
    expect(opts.to).toBe('/login')
    expect(opts.search).toEqual({ redirect: '/usuarios?x=1' })
  })

  it('requireAuth: com sessão devolve o usuário', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: me })
    await expect(requireAuth(queryClient, '/')).resolves.toEqual(me)
  })

  it('requireAuth: erro que não é 401 é repassado (não manda para login)', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new HttpError({ status: 0, code: 'NETWORK_ERROR', message: 'rede' }))
    await expect(requireAuth(queryClient, '/')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })

  it('requirePermission: sem permissão vai para /403', async () => {
    queryClient.setQueryData(['me'], me)
    const opts = await catchRedirect(Promise.resolve().then(() => requirePermission(queryClient, 'usuarios.ver')))
    expect(opts.to).toBe('/403')
  })

  it('requireAdmin: fora do grupo Administrador vai para /403', async () => {
    queryClient.setQueryData(['me'], { ...me, group: { id: 'g2', name: 'Gerentes', isSystem: false }, role: null, isAdmin: false })
    const opts = await catchRedirect(Promise.resolve().then(() => requireAdmin(queryClient)))
    expect(opts.to).toBe('/403')
  })

  it('requireAdmin: administrador passa', () => {
    queryClient.setQueryData(['me'], me)
    expect(() => requireAdmin(queryClient)).not.toThrow()
  })

  it('requirePermission: com permissão passa', () => {
    queryClient.setQueryData(['me'], me)
    expect(() => requirePermission(queryClient, 'clientes.ver')).not.toThrow()
  })

  it('requirePermission com lista: basta uma das permissões', async () => {
    queryClient.setQueryData(['me'], me)
    expect(() => requirePermission(queryClient, ['cobrancas.ver', 'clientes.ver'])).not.toThrow()
    const opts = await catchRedirect(Promise.resolve().then(() => requirePermission(queryClient, ['cobrancas.ver', 'cobrancas.editar'])))
    expect(opts.to).toBe('/403')
  })

  it('redirectIfAuthenticated: logado vai para o destino seguro', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: me })
    expect((await catchRedirect(redirectIfAuthenticated(queryClient, '/usuarios?a=1'))).href).toBe('/usuarios?a=1')
  })

  it('redirectIfAuthenticated: deslogado fica no login', async () => {
    vi.spyOn(api, 'get').mockImplementation(unauthorized)
    await expect(redirectIfAuthenticated(queryClient)).resolves.toBeUndefined()
  })

  it('safeRedirect só aceita caminhos internos', () => {
    expect(safeRedirect('/usuarios')).toBe('/usuarios')
    expect(safeRedirect('https://mal.com')).toBe('/')
    expect(safeRedirect('//mal.com')).toBe('/')
    expect(safeRedirect('/login')).toBe('/')
    expect(safeRedirect(undefined)).toBe('/')
  })
})
