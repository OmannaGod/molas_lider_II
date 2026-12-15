import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { requirePermission } from '@/features/auth/guards'
import { type CobrancaSearch, cobrancaSearchSchema } from '@/features/cobrancas/cobranca-search'
import { CobrancasPage } from '@/features/cobrancas/cobrancas-page'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/cobrancas')({
  validateSearch: cobrancaSearchSchema,
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.COBRANCAS_VER),
  head: headTitle('Cobranças'),
  component: Page,
})

function Page() {
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (patch: Partial<CobrancaSearch>) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  )
  return <CobrancasPage search={Route.useSearch()} onSearchChange={onSearchChange} />
}
