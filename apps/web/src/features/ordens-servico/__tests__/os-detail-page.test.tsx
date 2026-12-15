import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { OsDetailPage } from '@/features/ordens-servico/os-detail-page'
import { HttpError, api } from '@/lib/api'
import { ALL, osDetail, renderInRouter } from './fixtures'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>() } }))

function setup(permissions = ALL, os = osDetail()) {
  vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url === '/api/ordens-servico/12') return { data: os }
    throw new Error(`GET inesperado ${url}`)
  })
  renderInRouter(<OsDetailPage numero={12} />, permissions, '/ordens-servico/12')
  return { user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

describe('OsDetailPage', () => {
  it('mostra dados, itens com solda, pagamentos, pendências e totais', async () => {
    setup()
    expect(await screen.findByRole('region', { name: 'Dados da OS' })).toBeInTheDocument()
    const dados = screen.getByRole('region', { name: 'Dados da OS' })
    expect(within(dados).getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(within(dados).getByText('João Silva')).toBeInTheDocument()
    const servicos = screen.getByRole('region', { name: 'Serviços' })
    expect(within(servicos).getAllByText('Solda de suporte').length).toBeGreaterThan(0)
    expect(within(servicos).getAllByText('Solda').length).toBeGreaterThan(0)
    expect(within(screen.getByRole('region', { name: 'Materiais' })).getAllByText('1,5').length).toBeGreaterThan(0)
    const totais = screen.getByRole('region', { name: 'Totais' })
    expect(totais).toHaveTextContent('− R$ 50,00')
    expect(totais).toHaveTextContent('TotalR$ 450,00')
    expect(screen.getByRole('region', { name: 'Pendências' })).toHaveTextContent('1 pendente')
  })

  it('adiciona serviço com solda (quantidade com vírgula, valor em R$)', async () => {
    const { user } = setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: /Adicionar serviço/ }))
    const dialog = await screen.findByRole('dialog')
    await user.clear(within(dialog).getByLabelText(/Quantidade/))
    await user.type(within(dialog).getByLabelText(/Quantidade/), '2,5')
    await user.type(within(dialog).getByLabelText(/Valor unitário/), '12000')
    await user.type(within(dialog).getByLabelText(/Descrição/), 'Solda chassi')
    await user.click(within(dialog).getByLabelText('Serviço de solda'))
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/servicos', { quantidade: 2.5, descricao: 'Solda chassi', valorUnitario: 120, solda: true }),
    )
  })

  it('pagamento em boleto: prévia das parcelas e envio com vencimentos', async () => {
    const { user } = setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: /Adicionar pagamento/ }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Boleto' }))
    await user.type(within(dialog).getByLabelText(/Valor total/), '10000')
    await user.clear(within(dialog).getByLabelText('Nº de parcelas'))
    await user.type(within(dialog).getByLabelText('Nº de parcelas'), '3')
    expect(within(dialog).getByRole('status')).toHaveTextContent('2x R$ 33,33 + 1x R$ 33,34')
    expect(within(dialog).getByLabelText('Parcela 3')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/pagamentos', { tipo: 'BOLETO', valor: 100, parcelas: 3, vencimentos: [null, null, null] }),
    )
  })

  it('crédito: taxa obrigatória e prévia do valor líquido', async () => {
    const { user } = setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: /Adicionar pagamento/ }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('radio', { name: 'Crédito' }))
    await user.type(within(dialog).getByLabelText(/^Valor/), '20000')
    await user.clear(within(dialog).getByLabelText(/Taxa/))
    await user.type(within(dialog).getByLabelText(/Taxa/), '2,5')
    expect(within(dialog).getByRole('status')).toHaveTextContent('R$ 195,00')
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/pagamentos', { tipo: 'CREDITO', valor: 200, taxaPercentual: 2.5, parcelasCredito: 1 }),
    )
  })

  it('alterna o status da pendência e do pagamento', async () => {
    const { user } = setup()
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: osDetail() })
    const pend = await screen.findByRole('region', { name: 'Pendências' })
    await user.click(within(pend).getAllByRole('button', { name: 'Pendente' })[0]!)
    expect(patch).toHaveBeenCalledWith('/api/ordens-servico/12/pendencias/pe1', { status: 'REALIZADO' })
    const pag = screen.getByRole('region', { name: 'Pagamentos' })
    await user.click(within(pag).getAllByRole('button', { name: /Pago/ })[0]!)
    expect(patch).toHaveBeenCalledWith('/api/ordens-servico/12/pagamentos/p1', { status: 'PENDENTE' })
  })

  it('desconto %: ponto ou vírgula decimal; prévia meio-para-cima como a API', async () => {
    const os = osDetail({ desconto: 0, descontoTipo: null, totalGeral: 1.15 })
    const { user } = setup(ALL, os)
    const put = vi.spyOn(api, 'put').mockResolvedValue({ data: os })
    const sec = await screen.findByRole('region', { name: 'Desconto' })
    await user.type(within(sec).getByLabelText('Desconto em %'), '50')
    expect(sec).toHaveTextContent('= R$ 0,58')
    await user.clear(within(sec).getByLabelText('Desconto em %'))
    await user.type(within(sec).getByLabelText('Desconto em %'), '2.5')
    await user.click(within(sec).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(put).toHaveBeenCalledWith('/api/ordens-servico/12/desconto', { tipo: 'PERCENTUAL', valor: 2.5 }))
    await user.clear(within(sec).getByLabelText('Desconto em %'))
    await user.type(within(sec).getByLabelText('Desconto em %'), '12,345')
    await user.click(within(sec).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(put).toHaveBeenLastCalledWith('/api/ordens-servico/12/desconto', { tipo: 'PERCENTUAL', valor: 12.345 }))
  })

  it('desconto R$: máscara de moeda (dígitos são centavos)', async () => {
    const { user } = setup(ALL, osDetail({ desconto: 0, descontoTipo: null }))
    const put = vi.spyOn(api, 'put').mockResolvedValue({ data: osDetail() })
    const sec = await screen.findByRole('region', { name: 'Desconto' })
    await user.click(within(sec).getByRole('radio', { name: 'R$' }))
    await user.type(within(sec).getByLabelText('Desconto em R$'), '5000')
    expect(within(sec).getByLabelText('Desconto em R$')).toHaveValue('50,00')
    await user.click(within(sec).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(put).toHaveBeenCalledWith('/api/ordens-servico/12/desconto', { tipo: 'VALOR', valor: 50 }))
  })

  it('só visualização: sem botões de edição', async () => {
    setup(['ordens_servico.ver'])
    await screen.findByRole('region', { name: 'Dados da OS' })
    expect(screen.queryByRole('button', { name: /Adicionar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Imprimir' })).toBeInTheDocument()
  })

  it('orçamento: Fechar como OS chama converter', async () => {
    const { user } = setup(ALL, osDetail({ tipo: 'ORCAMENTO' }))
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: 'Fechar como OS' }))
    expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/converter')
  })

  it('404: OS não encontrada', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new HttpError({ status: 404, code: 'NOT_FOUND', message: 'x' }))
    renderInRouter(<OsDetailPage numero={12} />, ALL, '/ordens-servico/12')
    expect(await screen.findByText('OS não encontrada.')).toBeInTheDocument()
  })
})
