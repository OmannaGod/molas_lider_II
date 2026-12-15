import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { ClienteFormDialog } from '@/features/clientes/cliente-form-dialog'
import { HttpError, api } from '@/lib/api'
import { cliente, lookup } from './fixtures'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>(), warning: vi.fn<(m: string) => void>() } }))

function setup(props: { cliente?: ReturnType<typeof cliente> } = {}, onSubmit = vi.fn<(v: unknown) => Promise<void>>(() => Promise.resolve())) {
  render(<ClienteFormDialog open onOpenChange={() => {}} onSubmit={onSubmit} {...props} />)
  return { onSubmit, user: userEvent.setup() }
}

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('ClienteFormDialog', () => {
  it('pessoa jurídica por padrão: exige nome e razão social; envia só dígitos', async () => {
    const { onSubmit, user } = setup()
    expect(screen.getByRole('dialog', { name: 'Novo cliente' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Jurídica' })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findAllByText('Obrigatório')).toHaveLength(2)
    await user.type(screen.getByLabelText(/^Nome/), 'Transportes Silva')
    await user.type(screen.getByLabelText(/Razão social/), 'Silva LTDA')
    await user.type(screen.getByLabelText('Telefone'), '12998765432')
    expect(screen.getByLabelText('Telefone')).toHaveValue('(12) 99876-5432')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'JURIDICA', nome: 'Transportes Silva', razaoSocial: 'Silva LTDA', telefone: '12998765432', documento: null, indicadorIe: 9 }),
      ),
    )
  })

  it('pessoa física: CPF com máscara, sem razão social nem inscrições', async () => {
    const { onSubmit, user } = setup()
    await user.click(screen.getByRole('radio', { name: 'Física' }))
    expect(screen.queryByLabelText(/Razão social/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Inscrição estadual')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Nome/)).toHaveAttribute('placeholder', 'Nome completo')
    await user.type(screen.getByLabelText(/^Nome/), 'Ana Souza')
    await user.type(screen.getByLabelText('CPF'), '52998224724')
    expect(screen.getByLabelText('CPF')).toHaveValue('529.982.247-24')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('CPF inválido')).toBeInTheDocument()
    await user.clear(screen.getByLabelText('CPF'))
    await user.type(screen.getByLabelText('CPF'), '52998224725')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'FISICA', documento: '52998224725', razaoSocial: null })))
  })

  it('CNPJ completo consulta e preenche os campos vazios (nome = fantasia)', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: lookup })
    const { user } = setup()
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    expect(screen.getByLabelText('CNPJ')).toHaveValue('11.222.333/0001-81')
    await waitFor(() => expect(screen.getByLabelText(/Razão social/)).toHaveValue('SILVA TRANSPORTES LTDA'))
    expect(get).toHaveBeenCalledWith('/api/lookup/cnpj/11222333000181')
    expect(screen.getByLabelText(/^Nome/)).toHaveValue('TRANSPORTES SILVA')
    expect(screen.getByLabelText('Cidade')).toHaveValue('JACAREI')
    expect(screen.getByLabelText('CEP')).toHaveValue('12300-000')
    expect(screen.getByLabelText('Código IBGE do município')).toHaveValue('3524402')
  })

  it('pergunta antes de sobrescrever o que já foi digitado', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: lookup })
    const { user } = setup()
    await user.type(screen.getByLabelText(/^Nome/), 'Meu nome')
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    expect(await screen.findByText(/dados diferentes/)).toHaveTextContent('Nome')
    expect(screen.getByLabelText(/^Nome/)).toHaveValue('Meu nome')
    await user.click(screen.getByRole('button', { name: 'Substituir' }))
    expect(screen.getByLabelText(/^Nome/)).toHaveValue('TRANSPORTES SILVA')
  })

  it('avisa situação diferente de ATIVA e cliente já cadastrado', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { ...lookup, situacaoCadastral: 'BAIXADA', existingClienteId: 'x1' } })
    const { user } = setup()
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    expect(await screen.findByText(/Situação cadastral: BAIXADA/)).toBeInTheDocument()
    expect(screen.getByText(/já está cadastrado em outro cliente/)).toBeInTheDocument()
  })

  it('consulta indisponível (502): toast e segue manual', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new HttpError({ status: 502, code: 'CNPJ_LOOKUP_FAILED', message: 'x' }))
    const { user } = setup()
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Consulta de CNPJ indisponível agora. Preencha manualmente.'))
    expect(screen.getByLabelText(/Razão social/)).toHaveValue('')
  })

  it('CNPJ inválido não consulta', async () => {
    const get = vi.spyOn(api, 'get')
    const { user } = setup()
    await user.type(screen.getByLabelText('CNPJ'), '11222333000182')
    await user.click(screen.getByRole('button', { name: 'Consultar CNPJ' }))
    expect(await screen.findByText('CNPJ inválido')).toBeInTheDocument()
    expect(get).not.toHaveBeenCalled()
  })

  it('editar: carrega os dados formatados e não reconsulta o CNPJ salvo', async () => {
    const get = vi.spyOn(api, 'get')
    setup({ cliente: cliente() })
    expect(screen.getByRole('dialog', { name: 'Editar cliente' })).toBeInTheDocument()
    expect(screen.getByLabelText('CNPJ')).toHaveValue('11.222.333/0001-81')
    expect(screen.getByLabelText('Telefone')).toHaveValue('(12) 99876-5432')
    expect(screen.getByRole('checkbox', { name: 'Simples Nacional' })).toBeChecked()
    expect(get).not.toHaveBeenCalled()
  })
})
