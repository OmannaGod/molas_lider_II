import { parseDecimalBR, percentOfCents, toCents } from '@/lib/number'

describe('parseDecimalBR', () => {
  it('vírgula decimal; com vírgula, ponto é milhar; sem vírgula, ponto é decimal', () => {
    expect(parseDecimalBR('2,5')).toBe(2.5)
    expect(parseDecimalBR('2.5')).toBe(2.5)
    expect(parseDecimalBR('50.00')).toBe(50)
    expect(parseDecimalBR('1.234,56')).toBe(1234.56)
    expect(parseDecimalBR('10')).toBe(10)
  })
  it('inválido vira NaN', () => {
    expect(parseDecimalBR('')).toBeNaN()
    expect(parseDecimalBR('abc')).toBeNaN()
    expect(parseDecimalBR('1,2,3')).toBeNaN()
  })
})

describe('centavos', () => {
  it('soma sem resíduo de float', () => {
    expect([0.7, 0.1, 0.1, 0.1].reduce((s, v) => s + toCents(v), 0)).toBe(100)
  })
  it('percentual meio-para-cima: 50% de R$ 1,15 = R$ 0,58', () => {
    expect(percentOfCents(115, 50)).toBe(58)
    expect(percentOfCents(10000, 12.345)).toBe(1235)
  })
})
