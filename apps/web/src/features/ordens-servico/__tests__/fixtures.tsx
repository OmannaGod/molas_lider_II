import type { MeResponse, OsDetail, OsListItem } from '@molas/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { TooltipProvider } from '@/components/ui/tooltip'

export const osItem = (over: Partial<OsListItem> = {}): OsListItem => ({
  numero: 12,
  tipo: 'SERVICO',
  data: '2026-12-10',
  cliente: { id: 'c1', nome: 'Transportes Vale', documento: '11222333000181' },
  funcionarios: [{ id: 'f1', nomeCompleto: 'João Silva' }],
  placa: 'ABC1D23',
  modelo: 'SCANIA R450',
  nf: null,
  nfs: null,
  vencimento: null,
  totalServicos: 300,
  totalMateriais: 200,
  totalGeral: 500,
  desconto: 50,
  totalComDesconto: 450,
  tiposPagamento: ['PIX'],
  ...over,
})

export const osDetail = (over: Partial<OsDetail> = {}): OsDetail => ({
  ...osItem(),
  veiculoId: null,
  descontoTipo: 'VALOR',
  totalSolda: 100,
  totalPago: 100,
  servicos: [
    { id: 's1', quantidade: 1, descricao: 'Troca de feixe', valorUnitario: 200, valorTotal: 200, solda: false },
    { id: 's2', quantidade: 2, descricao: 'Solda de suporte', valorUnitario: 50, valorTotal: 100, solda: true },
  ],
  materiais: [{ id: 'm1', quantidade: 1.5, descricao: 'Grampo', valorUnitario: 133.33, valorTotal: 200 }],
  pagamentos: [
    {
      id: 'p1',
      tipo: 'PIX',
      aVista: true,
      parcelaNumero: 1,
      parcelaTotal: 1,
      vencimento: null,
      taxaPercentual: null,
      valor: 100,
      valorLiquido: 100,
      status: 'PAGO',
      pagoEm: '2026-12-10',
      createdAt: '',
    },
  ],
  pendencias: [{ id: 'pe1', descricao: 'Reapertar mola traseira', dataRetorno: '2026-12-20', status: 'PENDENTE', createdAt: '' }],
  createdAt: '',
  updatedAt: '',
  ...over,
})

export const me = (permissions: string[]): MeResponse => ({ user: { id: 'u', name: 'Ana', email: 'a@b.c' }, group: null, role: null, isAdmin: false, permissions })

export const ALL = ['ordens_servico.ver', 'ordens_servico.criar', 'ordens_servico.editar', 'ordens_servico.excluir']

/** Renderiza dentro de um router de memória (Links da OS) com QueryClient e TooltipProvider. */
export function renderInRouter(ui: ReactElement, permissions: string[], path = '/ordens-servico') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['me'], me(permissions))
  const root = createRootRoute({ component: () => <Outlet /> })
  const page = () => ui
  const routes = ['/ordens-servico', '/ordens-servico/$numero', '/cobrancas'].map((p) => createRoute({ getParentRoute: () => root, path: p, component: page }))
  const router = createRouter({ routeTree: root.addChildren(routes), history: createMemoryHistory({ initialEntries: [path] }) })
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { client, router }
}
