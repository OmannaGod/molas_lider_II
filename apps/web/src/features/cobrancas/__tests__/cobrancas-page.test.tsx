import type { Cobranca } from '@molas/shared'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { CobrancaSearch } from '@/features/cobrancas/cobranca-search'
import { CobrancasPage } from '@/features/cobrancas/cobrancas-page'
import { cobrancasPrintHtml } from '@/features/cobrancas/cobrancas-print'
import { renderInRouter } from '@/features/ordens-servico/__tests__/fixtures'
import { api } from '@/lib/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>() } }))

const cobranca = (over: Partial<Cobranca> = {}): Cobranca => ({
  pagamentoId: 'p1',
  osNumero: 42,
  osCodigo: '2026-0042',
  nf: '123',
  nfs: null,
  placa: 'ABC1234',
  modelo: 'VW 24.280',
  cliente: { id: 'c1', nome: 'Transportes Vale' },
  dataOs: '2026-12-01',
  tipo: 'BOLETO',
  parcelaNumero: 1,
  parcelaTotal: 3,
  vencimento: '2026-12-30',
  valor: 33.33,
  status: 'PENDENTE',
  pagoEm: null,
  ...over,
})

function setup(permissions: string[], search: CobrancaSearch = {}) {
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      data: [cobranca(), cobranca({ pagamentoId: 'p2', parcelaNumero: 2, status: 'PAGO', pagoEm: '2026-12-10' })],
      meta: { page: 1, pageSize: 20, total: 2, totalPages: 1 },
      resumo: { pendente: 33.33, vencido: 0, pago: 33.33 },
    },
  })
  const onSearchChange = vi.fn<(p: Partial<CobrancaSearch>) => void>()
  renderInRouter(<CobrancasPage search={search} onSearchChange={onSearchChange} />, permissions, '/cobrancas')
  return { get, onSearchChange, user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

describe('CobrancasPage', () => {
  it('lista parcelas com somas por status; filtros vão para a API (os como texto)', async () => {
    const { get } = setup(['cobrancas.ver', 'cobrancas.editar'], { os: '2026-0042', status: 'PENDENTE', ano: 2026, mes: 12 })
    const row = (await screen.findAllByText('#2026-0042'))[0]!.closest('tr')!
    expect(within(row).getByText('1/3')).toBeInTheDocument()
    expect(within(row).getByText('30/12/2026')).toBeInTheDocument()
    expect(within(row).getByText('R$ 33,33')).toBeInTheDocument()
    expect(screen.getByLabelText('Somas por status')).toHaveTextContent('Pendente: R$ 33,33')
    expect(get).toHaveBeenCalledWith('/api/cobrancas', {
      params: { tipo: 'BOLETO', os: '2026-0042', nf: undefined, nfs: undefined, cliente: undefined, placa: undefined, status: 'PENDENTE', ano: 2026, mes: 12, page: 1, pageSize: 20 },
    })
    expect(screen.getByRole('button', { name: 'Remover filtro OS: 2026-0042' })).toBeInTheDocument()
  })

  it('marca parcela como paga', async () => {
    const { user } = setup(['cobrancas.ver', 'cobrancas.editar'])
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: cobranca({ status: 'PAGO' }) })
    await user.click((await screen.findAllByRole('button', { name: 'Marcar OS #2026-0042 parcela 1/3 como paga' }))[0]!)
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/api/cobrancas/p1', { status: 'PAGO' }))
  })

  it('só ver: sem botão de status', async () => {
    setup(['cobrancas.ver'])
    await screen.findAllByText('#2026-0042')
    expect(screen.queryByRole('button', { name: /Marcar OS/ })).not.toBeInTheDocument()
  })

  it('aba PIX volta para a página 1', async () => {
    const { onSearchChange, user } = setup(['cobrancas.ver'], { page: 2 })
    await screen.findAllByText('#2026-0042')
    await user.click(screen.getByRole('tab', { name: 'PIX' }))
    expect(onSearchChange).toHaveBeenCalledWith({ tipo: 'PIX', page: undefined })
  })
})

describe('cobrancasPrintHtml', () => {
  it('tabela com total e filtros', () => {
    const html = cobrancasPrintHtml([cobranca(), cobranca({ valor: 33.34 })], 'BOLETO', 'Status: Pendente', new Date(2026, 11, 14))
    expect(html).toContain('Cobranças · Boletos')
    expect(html).toContain('Status: Pendente')
    expect(html).toContain('2 parcelas')
    expect(html).toContain('R$ 66,67')
  })
})
