import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { requirePermission } from '@/features/auth/guards'
import { type ClienteSearch, clienteSearchSchema } from '@/features/clientes/cliente-search'
import { ClientesPage } from '@/features/clientes/clientes-page'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/clientes')({
  validateSearch: clienteSearchSchema,
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.CLIENTES_VER),
  head: headTitle('Clientes'),
  component: Page,
})

function Page() {
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (patch: Partial<ClienteSearch>) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  )
  return <ClientesPage search={Route.useSearch()} onSearchChange={onSearchChange} />
}
