import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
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

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('OsDetailPage', () => {
  it('mostra dados, itens com solda, pagamentos, pendências e totais', async () => {
    setup()
    expect(await screen.findByRole('region', { name: 'Dados da OS' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'OS #2026-0012' })).toBeInTheDocument()
    const dados = screen.getByRole('region', { name: 'Dados da OS' })
    expect(within(dados).getByText('Nº OS').nextElementSibling).toHaveTextContent('#2026-0012')
    expect(within(dados).getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(within(dados).getByText('João Silva')).toBeInTheDocument()
    const servicos = screen.getByRole('region', { name: 'Serviços' })
    expect(within(servicos).getByRole('heading', { name: 'Serviços' })).toBeInTheDocument()
    expect(within(servicos).getAllByText('SOLDA DE SUPORTE').length).toBeGreaterThan(0)
    expect(within(servicos).getAllByText('Solda').length).toBeGreaterThan(0)
    expect(within(screen.getByRole('region', { name: 'Materiais' })).getAllByText('1,5').length).toBeGreaterThan(0)
    const pagTable = within(screen.getByRole('region', { name: 'Pagamentos' })).getByRole('table')
    expect(within(pagTable).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Tipo', 'Parcela', 'Vencimento', 'Taxa', 'Valor', 'Valor Líquido', 'Ações'])
    const totais = screen.getByRole('region', { name: 'Totais' })
    expect(totais).toHaveTextContent('Subtotal Serviços:R$ 300,00')
    expect(totais).toHaveTextContent('Subtotal Materiais:R$ 200,00')
    expect(totais).toHaveTextContent('Desconto:− R$ 50,00')
    expect(totais).toHaveTextContent('Total:R$ 450,00')
    expect(totais).toHaveTextContent('Total Pago:R$ 100,00')
    expect(screen.getByRole('region', { name: 'Pendências' })).toHaveTextContent('1 pendente')
  })

  it('adiciona serviço com solda (quantidade com vírgula, valor em R$)', async () => {
    const { user } = setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: 'Adicionar Serviço' }))
    const dialog = await screen.findByRole('dialog', { name: /Adicionar Serviço/ })
    await user.clear(within(dialog).getByLabelText(/Quantidade/))
    await user.type(within(dialog).getByLabelText(/Quantidade/), '2,5')
    await user.type(within(dialog).getByLabelText(/Valor Unitário/), '12000')
    await user.type(within(dialog).getByLabelText(/Descrição/), 'Solda chassi')
    await user.click(within(dialog).getByLabelText('Serviço de Solda'))
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/servicos', { quantidade: 2.5, descricao: 'Solda chassi', valorUnitario: 120, solda: true }),
    )
    expect(toast.success).toHaveBeenCalledWith('Serviço adicionado!')
  })

  it('pagamento em boleto: prévia das parcelas e envio com vencimentos', async () => {
    const { user } = setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: 'Adicionar Pagamento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar Pagamento' })
    await user.click(within(dialog).getByRole('radio', { name: 'Boleto' }))
    await user.type(within(dialog).getByLabelText(/Valor Total/), '10000')
    await user.clear(within(dialog).getByLabelText('Nº de Parcelas'))
    await user.type(within(dialog).getByLabelText('Nº de Parcelas'), '1')
    expect(within(dialog).queryByRole('status')).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Vencimento da parcela 1')).toBeInTheDocument()
    await user.clear(within(dialog).getByLabelText('Nº de Parcelas'))
    await user.type(within(dialog).getByLabelText('Nº de Parcelas'), '3')
    expect(within(dialog).getByRole('status')).toHaveTextContent('2x R$ 33,33 + 1x R$ 33,34')
    expect(within(dialog).getByText('Vencimentos')).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Vencimento da parcela 3')).toBeInTheDocument()
    expect(within(dialog).queryByText(/Saldo a lançar/)).not.toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/pagamentos', { tipo: 'BOLETO', valor: 100, parcelas: 3, vencimentos: [null, null, null] }),
    )
  })

  it('crédito: taxa obrigatória e prévia do valor líquido', async () => {
    const { user } = setup()
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    await user.click(await screen.findByRole('button', { name: 'Adicionar Pagamento' }))
    const dialog = await screen.findByRole('dialog', { name: 'Adicionar Pagamento' })
    await user.click(within(dialog).getByRole('radio', { name: 'Crédito' }))
    await user.type(within(dialog).getByLabelText(/^Valor/), '20000')
    const taxa = within(dialog).getByLabelText('Taxa da Maquininha (%)')
    expect(taxa).toHaveValue('')
    expect(taxa).toHaveAttribute('placeholder', 'Ex: 2.5')
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    expect(await within(dialog).findByText('Informe a taxa percentual.')).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
    await user.type(taxa, '2,5')
    expect(within(dialog).getByRole('status')).toHaveTextContent('Valor líquido (2,5% taxa):R$ 195,00')
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/pagamentos', { tipo: 'CREDITO', valor: 200, taxaPercentual: 2.5, parcelasCredito: 1 }),
    )
  })

  it('alterna o status da pendência; pagamento sem status no detalhe (fica em Cobranças)', async () => {
    const { user } = setup()
    const realizada = osDetail({ pendencias: [{ ...osDetail().pendencias[0]!, status: 'REALIZADO' }] })
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: realizada })
    const pend = await screen.findByRole('region', { name: 'Pendências' })
    const chip = within(pend).getAllByRole('button', { name: 'Pendente' })[0]!
    expect(chip).toHaveAttribute('title', 'Clique para alternar status')
    await user.click(chip)
    expect(patch).toHaveBeenCalledWith('/api/ordens-servico/12/pendencias/pe1', { status: 'REALIZADO' })
    expect((await within(pend).findAllByRole('button', { name: 'Realizado' })).length).toBeGreaterThan(0)
    const pag = screen.getByRole('region', { name: 'Pagamentos' })
    expect(within(pag).queryByRole('columnheader', { name: 'Status' })).not.toBeInTheDocument()
    expect(within(pag).queryByRole('button', { name: /Pago|Pendente/ })).not.toBeInTheDocument()
  })

  it('remover serviço: confirmação inline; "Não" cancela e "Sim" chama o DELETE', async () => {
    const { user } = setup()
    const del = vi.spyOn(api, 'delete').mockResolvedValue({ data: osDetail({ servicos: [osDetail().servicos[1]!] }) })
    const table = within(await screen.findByRole('region', { name: 'Serviços' })).getByRole('table')
    await user.click(within(table).getByRole('button', { name: 'Remover serviço Troca de feixe' }))
    expect(within(table).getByText('Confirmar?')).toBeInTheDocument()
    await user.click(within(table).getByRole('button', { name: 'Não' }))
    expect(within(table).queryByText('Confirmar?')).not.toBeInTheDocument()
    expect(del).not.toHaveBeenCalled()
    await user.click(within(table).getByRole('button', { name: 'Remover serviço Troca de feixe' }))
    await user.click(within(table).getByRole('button', { name: 'Sim' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/api/ordens-servico/12/servicos/s1'))
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Serviço removido.'))
    await waitFor(() => expect(within(table).queryByText('TROCA DE FEIXE')).not.toBeInTheDocument())
  })

  it('remover pagamento com erro mostra o toast fixo', async () => {
    const { user } = setup()
    vi.spyOn(api, 'delete').mockRejectedValue(new HttpError({ status: 500, code: 'INTERNAL', message: 'x' }))
    const table = within(await screen.findByRole('region', { name: 'Pagamentos' })).getByRole('table')
    await user.click(within(table).getByRole('button', { name: /^Remover pagamento/ }))
    await user.click(within(table).getByRole('button', { name: 'Sim' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Erro ao remover pagamento.'))
    await waitFor(() => expect(within(table).queryByText('Confirmar?')).not.toBeInTheDocument())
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

  it('só ordens_servico.ver: edição e remoção de itens continuam disponíveis', async () => {
    setup(['ordens_servico.ver'])
    await screen.findByRole('region', { name: 'Dados da OS' })
    for (const name of ['Adicionar Serviço', 'Adicionar Material', 'Adicionar Pagamento', 'Adicionar Pendência', 'Imprimir']) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument()
    }
    expect(screen.getByTitle('Editar OS')).toHaveAccessibleName('Editar')
    expect(screen.getAllByRole('button', { name: 'Remover serviço Troca de feixe' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: /^Remover pagamento/ }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Remover pendência Reapertar mola traseira' }).length).toBeGreaterThan(0)
  })

  it('orçamento: Fechar como OS chama converter', async () => {
    const { user } = setup(ALL, osDetail({ tipo: 'ORCAMENTO' }))
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: osDetail() })
    expect(await screen.findByRole('heading', { level: 1, name: 'Orçamento #2026-0012' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fechar como OS' }))
    expect(post).toHaveBeenCalledWith('/api/ordens-servico/12/converter')
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Orçamento convertido para OS!'))
  })

  it('404: OS não encontrada', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new HttpError({ status: 404, code: 'NOT_FOUND', message: 'x' }))
    renderInRouter(<OsDetailPage numero={12} />, ALL, '/ordens-servico/12')
    expect(await screen.findByText('OS não encontrada.')).toBeInTheDocument()
  })
})
