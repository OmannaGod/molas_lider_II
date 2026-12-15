import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { requirePermission } from '@/features/auth/guards'
import { OsListPage } from '@/features/ordens-servico/os-list-page'
import { type OsSearch, osSearchSchema } from '@/features/ordens-servico/os-search'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/ordens-servico/')({
  validateSearch: osSearchSchema,
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.ORDENS_SERVICO_VER),
  head: headTitle('Ordens de Serviço'),
  component: Page,
})

function Page() {
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (patch: Partial<OsSearch>) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  )
  return <OsListPage search={Route.useSearch()} onSearchChange={onSearchChange} />
}
