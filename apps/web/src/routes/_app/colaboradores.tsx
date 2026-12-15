import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { requirePermission } from '@/features/auth/guards'
import { type ColaboradorSearch, colaboradorSearchSchema } from '@/features/colaboradores/colaborador-search'
import { ColaboradoresPage } from '@/features/colaboradores/colaboradores-page'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/colaboradores')({
  validateSearch: colaboradorSearchSchema,
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.COLABORADORES_VER),
  head: headTitle('Colaboradores'),
  component: Page,
})

function Page() {
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (patch: Partial<ColaboradorSearch>) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  )
  return <ColaboradoresPage search={Route.useSearch()} onSearchChange={onSearchChange} />
}
