import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { EmDesenvolvimento } from '@/components/feedback/em-desenvolvimento'
import { requirePermission } from '@/features/auth/guards'
import { headTitle } from '@/lib/title'

// Provisória: a tela completa entra na fase 1 (ver plano do Frontend).
export const Route = createFileRoute('/_app/colaboradores')({
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.COLABORADORES_VER),
  head: headTitle('Colaboradores'),
  component: () => <EmDesenvolvimento eyebrow="Cadastros" title="Colaboradores" />,
})
