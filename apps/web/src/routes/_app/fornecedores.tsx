import { PERMISSIONS } from '@molas/shared'
import { createFileRoute } from '@tanstack/react-router'
import { useCallback } from 'react'
import { requirePermission } from '@/features/auth/guards'
import { type FornecedorSearch, fornecedorSearchSchema } from '@/features/fornecedores/fornecedor-search'
import { FornecedoresPage } from '@/features/fornecedores/fornecedores-page'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/_app/fornecedores')({
  validateSearch: fornecedorSearchSchema,
  beforeLoad: ({ context }) => requirePermission(context.queryClient, PERMISSIONS.FORNECEDORES_VER),
  head: headTitle('Fornecedores'),
  component: Page,
})

function Page() {
  const navigate = Route.useNavigate()
  const onSearchChange = useCallback(
    (patch: Partial<FornecedorSearch>) => navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true }),
    [navigate],
  )
  return <FornecedoresPage search={Route.useSearch()} onSearchChange={onSearchChange} />
}
