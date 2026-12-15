import { decimalToDigits, digitsToDecimal, formatBRL, maskBRL } from '@/lib/money'

describe('digitsToDecimal', () => {
  it('trata os dígitos como centavos', () => {
    expect(digitsToDecimal('5')).toBe('0.05')
    expect(digitsToDecimal('123456')).toBe('1234.56')
    expect(digitsToDecimal('000100')).toBe('1.00')
  })
  it('vazio vira vazio', () => expect(digitsToDecimal('')).toBe(''))
  it('valores grandes sem perder precisão', () => expect(digitsToDecimal('123456789012345')).toBe('1234567890123.45'))
})

describe('decimalToDigits', () => {
  it('aceita decimal da API', () => {
    expect(decimalToDigits('1234.56')).toBe('123456')
    expect(decimalToDigits('10')).toBe('1000')
    expect(decimalToDigits('10.5')).toBe('1050')
    expect(decimalToDigits('')).toBe('')
  })
})

describe('maskBRL', () => {
  it('formata com milhar e vírgula', () => {
    expect(maskBRL('123456')).toBe('1.234,56')
    expect(maskBRL('5')).toBe('0,05')
    expect(maskBRL('100000000')).toBe('1.000.000,00')
    expect(maskBRL('')).toBe('')
  })
})

describe('formatBRL', () => {
  it('exibe em reais', () => {
    expect(formatBRL('1234.56')).toBe('R$ 1.234,56')
    expect(formatBRL('0')).toBe('R$ 0,00')
    expect(formatBRL('-15.5')).toBe('-R$ 15,50')
  })
})
