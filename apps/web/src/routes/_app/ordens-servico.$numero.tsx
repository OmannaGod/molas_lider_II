import { PERMISSIONS } from '@molas/shared'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { requirePermission } from '@/features/auth/guards'
import { OsDetailPage } from '@/features/ordens-servico/os-detail-page'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/ordens-servico/$numero')({
  params: {
    parse: ({ numero }) => {
      const n = Number(numero)
      if (!Number.isInteger(n) || n < 1) throw notFound()
      return { numero: n }
    },
    stringify: ({ numero }) => ({ numero: String(numero) }),
  },
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.ORDENS_SERVICO_VER),
  head: ({ params }) => headTitle(`OS #${params.numero}`)(),
  component: Page,
})

function Page() {
  const { numero } = Route.useParams()
  return <OsDetailPage numero={numero} />
}
