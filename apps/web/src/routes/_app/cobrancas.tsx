import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { EmDesenvolvimento } from '@/components/feedback/em-desenvolvimento'
import { requirePermission } from '@/features/auth/guards'
import { headTitle } from '@/lib/title'

// Provisória: a tela completa entra na fase 1 (ver plano do Frontend).
export const Route = createFileRoute('/_app/cobrancas')({
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.COBRANCAS_VER),
  head: headTitle('Cobranças'),
  component: () => <EmDesenvolvimento eyebrow="Oficina" title="Cobranças" />,
})
