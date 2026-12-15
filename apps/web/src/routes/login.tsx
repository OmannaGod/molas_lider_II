import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { z } from 'zod'
import { redirectIfAuthenticated, safeRedirect } from '@/features/auth/guards'
import { signInWithEmail } from '@/features/auth/auth-client'
import { LoginPage as LoginScreen } from '@/features/auth/login-page'
import { meQueryKey } from '@/features/auth/me'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: ({ context, search }) => redirectIfAuthenticated(context.queryClient, search.redirect),
  head: headTitle('Entrar'),
  component: LoginRoute,
})

function LoginRoute() {
  const { redirect } = Route.useSearch()
  const { queryClient } = Route.useRouteContext()
  const navigate = useNavigate()

  const handleLogin = async (values: { email: string; password: string }) => {
    await signInWithEmail(values)
    await queryClient.invalidateQueries({ queryKey: meQueryKey })
    await navigate({ href: safeRedirect(redirect), replace: true })
  }

  return <LoginScreen onSubmit={handleLogin} />
}
