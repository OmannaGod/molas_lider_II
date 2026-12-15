import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { OsListPage } from '@/features/ordens-servico/os-list-page'
import type { OsSearch } from '@/features/ordens-servico/os-search'
import { HttpError, api } from '@/lib/api'
import { ALL, osDetail, osItem, renderInRouter } from './fixtures'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>() } }))

const resumo = { quantidade: 2, totalServicos: 600, totalMateriais: 400, totalGeral: 1000, desconto: 50, totalComDesconto: 950, totalPago: 0 }

function setup(
  permissions: string[],
  search: OsSearch = {},
  items = [osItem(), osItem({ numero: 11, codigo: '2026-0011', desconto: 0, totalComDesconto: 500, tiposPagamento: ['PIX', 'BOLETO', 'CREDITO'] })],
) {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: items, meta: { page: 1, pageSize: 15, total: items.length, totalPages: 1 }, resumo } })
  const onSearchChange = vi.fn<(p: Partial<OsSearch>) => void>()
  const { router } = renderInRouter(<OsListPage search={search} onSearchChange={onSearchChange} />, permissions)
  return { get, onSearchChange, router, user: userEvent.setup() }
}

const rowOf = async (codigo: string) => (await screen.findAllByText(`#${codigo}`))[0]!.closest('tr')!

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('OsListPage', () => {
  it('lista com totais, desconto, placa e formas de pagamento; mês atual por padrão', async () => {
    const { get } = setup([...ALL, 'cobrancas.ver'])
    expect(await screen.findByRole('link', { name: 'Cobranças' })).toBeInTheDocument()
    const table = (await rowOf('2026-0012')).closest('table')!
    for (const h of ['Nº OS', 'Data', 'Cliente', 'Placa', 'Modelo', 'Total Serviços', 'Total Materiais', 'Total Geral', 'Desconto', 'Total c/ Desconto', 'Pagamento', 'Ações']) {
      expect(within(table).getByRole('columnheader', { name: h })).toBeInTheDocument()
    }
    const row = await rowOf('2026-0012')
    expect(within(row).getByText('10/12/2026')).toBeInTheDocument()
    expect(within(row).getByText('Transportes Vale')).toBeInTheDocument()
    expect(within(row).getByText('ABC1D23')).toBeInTheDocument()
    expect(within(row).getByText('R$ 500,00')).toBeInTheDocument()
    expect(within(row).getByText('R$ 50,00')).toBeInTheDocument()
    expect(within(row).getByText('R$ 450,00')).toBeInTheDocument()
    expect(within(row).getByText('PIX')).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Ver' })).toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Excluir OS #2026-0012' })).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /Converter/ })).not.toBeInTheDocument()
    const hoje = new Date()
    expect(get).toHaveBeenCalledWith('/api/ordens-servico', {
      params: { tipo: 'SERVICO', page: 1, pageSize: 15, ano: hoje.getFullYear(), mes: hoje.getMonth() + 1, placa: undefined, clienteId: undefined },
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Ordens de Serviço' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atualizar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Filtrar/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Nova OS' })).toBeInTheDocument()
  })

  it('lista vazia mostra o texto e a dica', async () => {
    setup(ALL, {}, [])
    expect((await screen.findAllByText('Nenhuma OS encontrada'))[0]).toBeInTheDocument()
    expect(screen.getAllByText('Clique em + Nova OS para cadastrar.')[0]).toBeInTheDocument()
  })

  it('gráfico do ano com erro mostra a mensagem e tentar de novo', async () => {
    const { get, user } = setup(ALL, { ano: 2025, mes: 3 })
    await rowOf('2026-0012')
    get.mockRejectedValue(new HttpError({ status: 500, code: 'INTERNAL', message: 'Falhou o gráfico' }))
    await user.click(screen.getByRole('button', { name: 'Gráfico' }))
    expect(await screen.findByRole('heading', { name: 'Controle de OS — 2025' })).toBeInTheDocument()
    expect(await screen.findByText('Falhou o gráfico')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/ordens-servico/graficos/mensal', { params: { ano: 2025 } })
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Imprimir gráfico' })).toBeInTheDocument()
  })

  it('3+ formas: mostra a primeira e +N', async () => {
    setup(ALL)
    const row = await rowOf('2026-0011')
    expect(within(row).getByText('+2')).toBeInTheDocument()
  })

  it('data exata vai para a API sem ano/mês', async () => {
    const { get } = setup(ALL, { data: '2026-12-05', placa: 'ABC', tipo: 'ORCAMENTO' })
    await rowOf('2026-0012')
    expect(get).toHaveBeenCalledWith('/api/ordens-servico', { params: { tipo: 'ORCAMENTO', page: 1, pageSize: 15, data: '2026-12-05', placa: 'ABC', clienteId: undefined } })
  })

  it('troca de aba volta para a página 1', async () => {
    const { onSearchChange, user } = setup(ALL, { page: 3 })
    await rowOf('2026-0012')
    expect(screen.getByRole('tab', { name: 'Ordens de Serviço' })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('tab', { name: 'Orçamentos' }))
    expect(onSearchChange).toHaveBeenCalledWith({ tipo: 'ORCAMENTO', page: undefined })
  })

  it('"Ver" abre o detalhe da OS pelo número', async () => {
    const { router, user } = setup(ALL)
    await user.click(within(await rowOf('2026-0012')).getByRole('button', { name: 'Ver' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/ordens-servico/12'))
  })

  it('orçamento: "→ OS" converte direto, sem confirmação', async () => {
    const { user } = setup(ALL, { tipo: 'ORCAMENTO' }, [osItem({ tipo: 'ORCAMENTO' })])
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    const row = await rowOf('2026-0012')
    const btn = within(row).getByRole('button', { name: 'Converter orçamento #2026-0012 para OS' })
    expect(btn).toHaveAttribute('title', 'Converter para Ordem de Serviço')
    await user.click(btn)
    expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/converter')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Orçamento convertido para OS!'))
  })

  it('orçamento: erro ao converter mostra o toast', async () => {
    const { user } = setup(ALL, { tipo: 'ORCAMENTO' }, [osItem({ tipo: 'ORCAMENTO' })])
    vi.spyOn(api, 'post').mockRejectedValue(new HttpError({ status: 500, code: 'INTERNAL', message: 'x' }))
    await user.click(within(await rowOf('2026-0012')).getByRole('button', { name: 'Converter orçamento #2026-0012 para OS' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao converter orçamento.'))
  })

  it('excluir: confirmação inline; "Não" cancela e "Sim" chama o DELETE', async () => {
    const { user } = setup(ALL)
    const del = vi.spyOn(api, 'delete').mockResolvedValue({ data: null })
    let row = await rowOf('2026-0012')
    await user.click(within(row).getByRole('button', { name: 'Excluir OS #2026-0012' }))
    expect(within(row).getByText('Confirmar?')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: 'Ver' })).not.toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Não' }))
    expect(within(row).queryByText('Confirmar?')).not.toBeInTheDocument()
    expect(del).not.toHaveBeenCalled()

    row = await rowOf('2026-0012')
    await user.click(within(row).getByRole('button', { name: 'Excluir OS #2026-0012' }))
    await user.click(within(row).getByRole('button', { name: 'Sim' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/api/ordens-servico/12'))
    expect(del).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('OS excluída.'))
  })

  it('excluir: erro da API mostra o toast', async () => {
    const { user } = setup(ALL)
    vi.spyOn(api, 'delete').mockRejectedValue(new HttpError({ status: 500, code: 'INTERNAL', message: 'x' }))
    const row = await rowOf('2026-0012')
    await user.click(within(row).getByRole('button', { name: 'Excluir OS #2026-0012' }))
    await user.click(within(row).getByRole('button', { name: 'Sim' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao excluir OS.'))
  })

  it('sem ordens_servico.excluir: tem Nova OS e Ver, mas não o botão de excluir', async () => {
    setup(['ordens_servico.ver'])
    const row = await rowOf('2026-0012')
    expect(screen.getByRole('button', { name: 'Nova OS' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cobranças' })).not.toBeInTheDocument()
    expect(within(row).getByRole('button', { name: 'Ver' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument()
  })
})
