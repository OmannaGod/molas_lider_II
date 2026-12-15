import type { Veiculo } from '@molas/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { VeiculosDialog } from '@/features/clientes/veiculos-dialog'
import { HttpError, api } from '@/lib/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>() } }))

const veiculo = (over: Partial<Veiculo> = {}): Veiculo => ({ id: 'v1', clienteId: 'c1', modelo: 'SCANIA R450', placa: 'ABC1234', createdAt: '', ...over })

function setup(canEdit = true, veiculos: Veiculo[] = [veiculo(), veiculo({ id: 'v2', modelo: 'VOLVO FH', placa: 'BRA2E19' })]) {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: veiculos } })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <VeiculosDialog open onOpenChange={() => {}} cliente={{ id: 'c1', nome: 'Transportes Silva' }} canEdit={canEdit} />
    </QueryClientProvider>,
  )
  return { get, user: userEvent.setup() }
}

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('VeiculosDialog', () => {
  it('lista modelo e placa (antiga com hífen, Mercosul sem)', async () => {
    const { get } = setup()
    const list = await screen.findByRole('list', { name: 'Veículos' })
    expect(within(list).getByText('SCANIA R450')).toBeInTheDocument()
    expect(within(list).getByText('ABC-1234')).toBeInTheDocument()
    expect(within(list).getByText('BRA2E19')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/clientes/c1/veiculos')
  })

  it('adiciona: modelo em maiúsculas e placa sem hífen', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: veiculo({ id: 'v3', modelo: 'MB ACTROS', placa: 'XYZ9876' }) })
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: 'Adicionar veículo' }))
    await user.type(screen.getByLabelText(/Modelo/), 'mb actros')
    await user.type(screen.getByLabelText(/Placa/), 'xyz9876')
    expect(screen.getByLabelText(/Placa/)).toHaveValue('XYZ-9876')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/clientes/c1/veiculos', { modelo: 'MB ACTROS', placa: 'XYZ9876' }))
    expect(toast.success).toHaveBeenCalledWith('Veículo adicionado.')
  })

  it('placa repetida (409) vai para o campo', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(
      new HttpError({ status: 409, code: 'PLACA_IN_USE', message: 'Placa já cadastrada', details: [{ path: 'placa', message: 'Placa já cadastrada' }] }),
    )
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: 'Adicionar veículo' }))
    await user.type(screen.getByLabelText(/Modelo/), 'X')
    await user.type(screen.getByLabelText(/Placa/), 'ABC1D23')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByText('Placa já cadastrada')).toBeInTheDocument()
  })

  it('placa inválida não envia', async () => {
    const post = vi.spyOn(api, 'post')
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: 'Adicionar veículo' }))
    await user.type(screen.getByLabelText(/Modelo/), 'X')
    await user.type(screen.getByLabelText(/Placa/), 'AB12')
    await user.click(screen.getByRole('button', { name: 'Adicionar' }))
    expect(await screen.findByText(/Placa inválida/)).toBeInTheDocument()
    expect(post).not.toHaveBeenCalled()
  })

  it('edita e remove com confirmação', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: veiculo({ modelo: 'SCANIA R500' }) })
    const del = vi.spyOn(api, 'delete').mockResolvedValue({ data: null })
    const { user } = setup()
    await user.click(await screen.findByRole('button', { name: 'Editar ABC-1234' }))
    expect(screen.getByLabelText(/Modelo/)).toHaveValue('SCANIA R450')
    await user.clear(screen.getByLabelText(/Modelo/))
    await user.type(screen.getByLabelText(/Modelo/), 'scania r500')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/api/veiculos/v1', { modelo: 'SCANIA R500', placa: 'ABC1234' }))
    await user.click(screen.getByRole('button', { name: 'Remover BRA2E19' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar remoção' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/api/veiculos/v2'))
    expect(toast.success).toHaveBeenCalledWith('Veículo removido.')
  })

  it('somente leitura: sem adicionar, editar nem remover', async () => {
    setup(false)
    await screen.findByText('SCANIA R450')
    expect(screen.queryByRole('button', { name: 'Adicionar veículo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Editar|Remover/ })).not.toBeInTheDocument()
  })
})
