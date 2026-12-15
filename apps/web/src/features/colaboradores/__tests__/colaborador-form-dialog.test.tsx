import type { CepLookup } from '@molas/shared'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { ColaboradorFormDialog } from '@/features/colaboradores/colaborador-form-dialog'
import { HttpError, api } from '@/lib/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>(), warning: vi.fn<(m: string) => void>() } }))

const cep: CepLookup = { cep: '12231030', rua: 'Rua Taubaté', bairro: 'Vila Nair', cidade: 'São José dos Campos', uf: 'SP', codigoMunicipioIbge: '3549904' }

function setup() {
  render(<ColaboradorFormDialog open onOpenChange={() => {}} onSubmit={() => Promise.resolve()} />)
  return userEvent.setup()
}

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('ColaboradorFormDialog: consulta de CEP', () => {
  it('ao completar o CEP, consulta e preenche Rua e Bairro vazios', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: cep })
    const user = setup()
    await user.type(screen.getByLabelText('CEP'), '12231030')
    await waitFor(() => expect(screen.getByLabelText('Rua')).toHaveValue('Rua Taubaté'))
    expect(screen.getByLabelText('Bairro')).toHaveValue('Vila Nair')
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('/api/lookup/cep/12231030')
  })

  it('não sobrescreve o que o usuário já digitou', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: cep })
    const user = setup()
    await user.type(screen.getByLabelText('Bairro'), 'Centro')
    await user.type(screen.getByLabelText('CEP'), '12231030')
    await waitFor(() => expect(screen.getByLabelText('Rua')).toHaveValue('Rua Taubaté'))
    expect(screen.getByLabelText('Bairro')).toHaveValue('Centro')
  })

  it('CEP não encontrado: toast e nada preenchido', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new HttpError({ status: 404, code: 'CEP_NOT_FOUND', message: 'x' }))
    const user = setup()
    await user.type(screen.getByLabelText('CEP'), '99999999')
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('CEP não encontrado. Preencha o endereço manualmente.'))
    expect(screen.getByLabelText('Rua')).toHaveValue('')
  })
})
