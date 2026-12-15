import type { MeResponse } from '@molas/shared'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { meQueryKey } from '@/features/auth/me'
import { homePath } from '@/features/layout/nav'
import { headTitle } from '@/lib/title'

/** "/" (e o pós-login sem destino): vai para a primeira tela do menu que o usuário pode abrir. */
export const Route = createFileRoute('/_app/')({
  beforeLoad: ({ context }) => {
    const target = homePath(context.queryClient.getQueryData<MeResponse>(meQueryKey))
    if (target) throw redirect({ to: target, replace: true })
  },
  head: headTitle('Início'),
  component: SemModulos,
})

/** Usuário sem nenhuma permissão de tela. */
function SemModulos() {
  return (
    <section className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
      <p className="font-medium text-neutral-700">Seu usuário ainda não tem acesso a nenhum módulo.</p>
      <p className="text-sm text-neutral-500">Fale com o administrador para liberar as permissões do seu grupo.</p>
    </section>
  )
}
