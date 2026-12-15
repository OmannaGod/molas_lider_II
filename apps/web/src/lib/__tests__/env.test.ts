import { resolveApiUrl } from '@/lib/env'

describe('resolveApiUrl', () => {
  it('usa a URL definida, sem barra no final', () => {
    expect(resolveApiUrl('https://api.exemplo.com/', false)).toBe('https://api.exemplo.com')
  })

  it('vazio = mesma origem (caminhos relativos)', () => {
    expect(resolveApiUrl('', false)).toBe('')
    expect(resolveApiUrl('  ', true)).toBe('')
  })

  it('sem variável: localhost:3333 em dev, mesma origem no build de produção', () => {
    expect(resolveApiUrl(undefined, true)).toBe('http://localhost:3333')
    expect(resolveApiUrl(undefined, false)).toBe('')
  })
})
