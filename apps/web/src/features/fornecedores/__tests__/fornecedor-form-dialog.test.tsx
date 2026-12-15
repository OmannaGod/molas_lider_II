import type { CnpjLookup } from '@molas/shared'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { FornecedorFormDialog } from '@/features/fornecedores/fornecedor-form-dialog'
import { HttpError, api } from '@/lib/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>(), warning: vi.fn<(m: string) => void>() } }))

const lookup: CnpjLookup = {
  cnpj: '11222333000181',
  razaoSocial: 'ACO FORTE LTDA',
  nomeFantasia: 'ACO FORTE',
  telefone: '1233334444',
  email: null,
  cep: '12231030',
  rua: 'RUA TAUBATE',
  numero: '36',
  complemento: null,
  bairro: 'VILA NAIR',
  cidade: 'SAO JOSE DOS CAMPOS',
  uf: 'SP',
  codigoMunicipioIbge: '3549904',
  situacaoCadastral: 'ATIVA',
  existingClienteId: null,
  existingFornecedorId: null,
}

function setup(onSubmit = vi.fn<(v: unknown) => Promise<void>>(() => Promise.resolve())) {
  render(<FornecedorFormDialog open onOpenChange={() => {}} onSubmit={onSubmit} />)
  return { onSubmit, user: userEvent.setup() }
}

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('FornecedorFormDialog', () => {
  it('exige razão social e envia CNPJ/telefone só com dígitos', async () => {
    const { onSubmit, user } = setup()
    expect(screen.getByRole('dialog', { name: 'Novo fornecedor' })).toBeInTheDocument()
    expect(screen.queryByLabelText('UF')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Obrigatório')).toBeInTheDocument()
    await user.type(screen.getByLabelText(/Razão social/), 'ACME')
    await user.type(screen.getByLabelText('Telefone'), '12999998888')
    await user.type(screen.getByLabelText('Responsável'), 'Carlos')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ razaoSocial: 'ACME', telefone: '12999998888', responsavel: 'Carlos', cnpj: null })),
    )
  })

  it('CNPJ completo consulta /api/lookup e preenche os campos vazios', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: lookup })
    const { user } = setup()
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    await waitFor(() => expect(screen.getByLabelText(/Razão social/)).toHaveValue('ACO FORTE LTDA'))
    expect(get).toHaveBeenCalledWith('/api/lookup/cnpj/11222333000181')
    expect(screen.getByLabelText('Nome fantasia')).toHaveValue('ACO FORTE')
    expect(screen.getByLabelText('Cidade')).toHaveValue('SAO JOSE DOS CAMPOS')
    expect(screen.getByLabelText('CEP')).toHaveValue('12231-030')
  })

  it('avisa fornecedor já cadastrado com o CNPJ', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { ...lookup, existingFornecedorId: 'f9', situacaoCadastral: 'INAPTA' } })
    const { user } = setup()
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    expect(await screen.findByText(/já está cadastrado/)).toBeInTheDocument()
    expect(screen.getByText(/Situação cadastral: INAPTA/)).toBeInTheDocument()
  })

  it('CNPJ repetido (409) vai para o campo', async () => {
    const onSubmit = vi.fn<(v: unknown) => Promise<void>>(() =>
      Promise.reject(new HttpError({ status: 409, code: 'CNPJ_IN_USE', message: 'CNPJ já cadastrado em outro fornecedor' })),
    )
    vi.spyOn(api, 'get').mockRejectedValue(new HttpError({ status: 502, code: 'CNPJ_LOOKUP_FAILED', message: 'x' }))
    const { user } = setup(onSubmit)
    await user.type(screen.getByLabelText(/Razão social/), 'ACME')
    await user.type(screen.getByLabelText('CNPJ'), '11222333000181')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Consulta de CNPJ indisponível agora. Preencha manualmente.'))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('CNPJ já cadastrado em outro fornecedor')).toBeInTheDocument()
  })
})
