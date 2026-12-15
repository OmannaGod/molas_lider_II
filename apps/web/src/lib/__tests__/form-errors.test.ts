import { applyApiError } from '@/lib/form-errors'
import { HttpError } from '@/lib/api'

const setError = vi.fn<(name: string, error: { type: string; message: string }) => void>()

describe('applyApiError', () => {
  beforeEach(() => setError.mockReset())

  it('VALIDATION_ERROR com details vira erro nos campos', () => {
    const err = new HttpError({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Dados inválidos',
      details: [{ path: 'groupId', message: 'Grupo não existe' }],
    })
    const rest = applyApiError(err, setError, { fields: ['name', 'groupId'] })
    expect(setError).toHaveBeenCalledWith('groupId', { type: 'server', message: 'Grupo não existe' })
    expect(rest).toBeNull()
  })

  it('código mapeado vai para o campo', () => {
    const err = new HttpError({ status: 409, code: 'EMAIL_IN_USE', message: 'E-mail já cadastrado' })
    expect(applyApiError(err, setError, { codes: { EMAIL_IN_USE: 'email' } })).toBeNull()
    expect(setError).toHaveBeenCalledWith('email', { type: 'server', message: 'E-mail já cadastrado' })
  })

  it('outros erros devolvem a mensagem geral', () => {
    const err = new HttpError({ status: 409, code: 'LAST_ADMIN', message: 'Último admin' })
    expect(applyApiError(err, setError, { codes: { EMAIL_IN_USE: 'email' } })).toBe('Último admin')
    expect(setError).not.toHaveBeenCalled()
  })
})
