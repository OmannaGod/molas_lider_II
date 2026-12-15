import { initials, shortName } from '@/lib/name'

describe('shortName', () => {
  it('primeiro nome + último sobrenome', () => {
    expect(shortName('Lucas Pereira da Silva')).toBe('Lucas Silva')
  })
  it('nome único ou com dois nomes fica igual', () => {
    expect(shortName('Ana')).toBe('Ana')
    expect(shortName('Ana Souza')).toBe('Ana Souza')
  })
  it('ignora espaços extras', () => {
    expect(shortName('  Lucas   Pereira  Silva ')).toBe('Lucas Silva')
  })
})

describe('initials', () => {
  it('iniciais do primeiro e do último nome', () => {
    expect(initials('Lucas Pereira da Silva')).toBe('LS')
    expect(initials('ana')).toBe('A')
  })
})
