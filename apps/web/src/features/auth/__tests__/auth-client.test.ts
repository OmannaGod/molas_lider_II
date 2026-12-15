import { authErrorToHttpError, parseRetryAfter, retryAfterOf } from '@/features/auth/auth-client'

describe('authErrorToHttpError', () => {
  it('credenciais inválidas', () => {
    expect(authErrorToHttpError({ status: 401, code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }).message).toBe(
      'E-mail ou senha inválidos.',
    )
  })
  it('429 no formato padrão da API: usa a mensagem e o Retry-After', () => {
    const err = authErrorToHttpError(
      { status: 429, error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Tente novamente em 2 minutos.' } },
      120,
    )
    expect(err.code).toBe('RATE_LIMITED')
    expect(err.message).toBe('Muitas tentativas. Tente novamente em 2 minutos.')
    expect(retryAfterOf(err)).toBe(120)
  })
  it('429 sem header: tira os minutos da mensagem', () => {
    const err = authErrorToHttpError({ status: 429, error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Tente novamente em 3 minutos.' } })
    expect(retryAfterOf(err)).toBe(180)
  })
  it('muitas tentativas sem mensagem da API', () => {
    expect(authErrorToHttpError({ status: 429, message: 'Too many requests' }).message).toBe(
      'Muitas tentativas. Aguarde alguns instantes e tente de novo.',
    )
  })
  it('parseRetryAfter aceita segundos e data HTTP', () => {
    expect(parseRetryAfter('90')).toBe(90)
    expect(parseRetryAfter(null)).toBeUndefined()
    expect(parseRetryAfter(new Date(Date.now() + 61_000).toUTCString())).toBeGreaterThanOrEqual(59)
    expect(parseRetryAfter('lixo')).toBeUndefined()
  })
  it('sem conexão', () => {
    expect(authErrorToHttpError({ status: 0 }).code).toBe('NETWORK_ERROR')
  })
  it('outro erro usa mensagem genérica', () => {
    expect(authErrorToHttpError({ status: 500, message: 'boom' }).message).toBe('Não foi possível entrar agora. Tente novamente.')
  })
})
