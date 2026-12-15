import { formatCep, formatCnpj, formatPhone } from '@/lib/masks'

describe('formatCnpj', () => {
  it('mascara enquanto digita', () => {
    expect(formatCnpj('11')).toBe('11')
    expect(formatCnpj('11222')).toBe('11.222')
    expect(formatCnpj('11222333')).toBe('11.222.333')
    expect(formatCnpj('112223330001')).toBe('11.222.333/0001')
    expect(formatCnpj('11222333000181')).toBe('11.222.333/0001-81')
  })

  it('ignora o que passar de 14 dígitos e caracteres soltos', () => {
    expect(formatCnpj('11.222.333/0001-8199')).toBe('11.222.333/0001-81')
    expect(formatCnpj('ab')).toBe('')
  })
})

describe('formatPhone', () => {
  it('fixo (10 dígitos) e celular (11 dígitos)', () => {
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444')
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321')
  })

  it('parcial enquanto digita', () => {
    expect(formatPhone('1')).toBe('(1')
    expect(formatPhone('119')).toBe('(11) 9')
    expect(formatPhone('119876')).toBe('(11) 9876')
    expect(formatPhone('')).toBe('')
  })
})

describe('formatCep', () => {
  it('00000-000', () => {
    expect(formatCep('01310')).toBe('01310')
    expect(formatCep('01310100')).toBe('01310-100')
    expect(formatCep('013101009')).toBe('01310-100')
  })
})
