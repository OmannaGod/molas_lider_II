import { QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { meQueryKey } from '@/features/auth/me'
import { setUnauthorizedHandler } from '@/lib/api'
import { routeTree } from './routeTree.gen'

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
})

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
})

// Sessão expirada em qualquer chamada (401): limpa o usuário e volta ao login guardando o destino.
setUnauthorizedHandler(() => {
  queryClient.removeQueries({ queryKey: meQueryKey })
  const { pathname, href } = router.state.location
  if (pathname === '/login') return
  void router.navigate({ to: '/login', search: { redirect: href }, replace: true })
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
