import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OsListPage } from '@/features/ordens-servico/os-list-page'
import type { OsSearch } from '@/features/ordens-servico/os-search'
import { HttpError, api } from '@/lib/api'
import { ALL, osItem, renderInRouter } from './fixtures'

const resumo = { quantidade: 2, totalServicos: 600, totalMateriais: 400, totalGeral: 1000, desconto: 50, totalComDesconto: 950 }

function setup(permissions: string[], search: OsSearch = {}, items = [osItem(), osItem({ numero: 11, desconto: 0, totalComDesconto: 500, tiposPagamento: ['PIX', 'BOLETO', 'CREDITO'] })]) {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: items, meta: { page: 1, pageSize: 15, total: items.length, totalPages: 1 }, resumo } })
  const onSearchChange = vi.fn<(p: Partial<OsSearch>) => void>()
  renderInRouter(<OsListPage search={search} onSearchChange={onSearchChange} />, permissions)
  return { get, onSearchChange, user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

describe('OsListPage', () => {
  it('lista com totais, desconto, placa e formas de pagamento; mês atual por padrão', async () => {
    const { get } = setup([...ALL, 'cobrancas.ver'])
    expect(await screen.findByRole('link', { name: 'Cobranças' })).toBeInTheDocument()
    const row = (await screen.findAllByText('#12'))[0]!.closest('tr')!
    expect(within(row).getByText('10/12/2026')).toBeInTheDocument()
    expect(within(row).getByText('Transportes Vale')).toBeInTheDocument()
    expect(within(row).getByText('ABC1D23')).toBeInTheDocument()
    expect(within(row).getByText('R$ 500,00')).toBeInTheDocument()
    expect(within(row).getByText('R$ 50,00')).toBeInTheDocument()
    expect(within(row).getByText('R$ 450,00')).toBeInTheDocument()
    expect(within(row).getByText('PIX')).toBeInTheDocument()
    const hoje = new Date()
    expect(get).toHaveBeenCalledWith('/api/ordens-servico', {
      params: { tipo: 'SERVICO', page: 1, pageSize: 15, ano: hoje.getFullYear(), mes: hoje.getMonth() + 1, placa: undefined, clienteId: undefined },
    })
    expect(screen.getByLabelText('Resumo do filtro')).toHaveTextContent('2 registros')
    expect(screen.getByLabelText('Resumo do filtro')).toHaveTextContent('R$ 950,00')
    expect(screen.getByRole('button', { name: 'Nova OS' })).toBeInTheDocument()
  })

  it('gráfico com erro mostra a mensagem e tentar de novo', async () => {
    const { get, user } = setup(ALL)
    await screen.findAllByText('#12')
    get.mockRejectedValue(new HttpError({ status: 500, code: 'INTERNAL', message: 'Falhou o gráfico' }))
    await user.click(screen.getByRole('button', { name: 'Gráfico' }))
    expect(await screen.findByText('Falhou o gráfico')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })

  it('3+ formas: mostra a primeira e +N', async () => {
    setup(ALL)
    const row = (await screen.findAllByText('#11'))[0]!.closest('tr')!
    expect(within(row).getByText('+2')).toBeInTheDocument()
  })

  it('data exata vai para a API sem ano/mês e aparece no chip', async () => {
    const { get, onSearchChange, user } = setup(ALL, { data: '2026-12-05', placa: 'ABC', tipo: 'ORCAMENTO' })
    await screen.findAllByText('#12')
    expect(get).toHaveBeenCalledWith('/api/ordens-servico', { params: { tipo: 'ORCAMENTO', page: 1, pageSize: 15, data: '2026-12-05', placa: 'ABC', clienteId: undefined } })
    await user.click(screen.getByRole('button', { name: 'Remover filtro Data: 05/12/2026' }))
    expect(onSearchChange).toHaveBeenCalledWith({ data: undefined, page: undefined })
  })

  it('troca de aba volta para a página 1', async () => {
    const { onSearchChange, user } = setup(ALL, { page: 3 })
    await screen.findAllByText('#12')
    await user.click(screen.getByRole('tab', { name: 'Orçamentos' }))
    expect(onSearchChange).toHaveBeenCalledWith({ tipo: 'ORCAMENTO', page: undefined })
  })

  it('orçamento: converter em OS pelo menu de ações', async () => {
    const { user } = setup(ALL, { tipo: 'ORCAMENTO' }, [osItem({ tipo: 'ORCAMENTO' })])
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { ...osItem(), veiculoId: null } })
    const row = (await screen.findAllByText('#12'))[0]!.closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Ações de Orçamento #12' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Converter em OS' }))
    expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/converter')
  })

  it('só visualização: sem Nova OS e só "Ver" nas ações', async () => {
    const { user } = setup(['ordens_servico.ver'])
    const row = (await screen.findAllByText('#12'))[0]!.closest('tr')!
    expect(screen.queryByRole('button', { name: 'Nova OS' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cobranças' })).not.toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Ações de OS #12' }))
    expect(await screen.findByRole('menuitem', { name: 'Ver' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Excluir' })).not.toBeInTheDocument()
  })
})
