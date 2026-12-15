import { formatCep, formatCnpj, formatCpf, formatDocumento, formatPhone, formatPlaca, formatRg, normalizeRg } from '@/lib/masks'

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

describe('formatCpf / formatDocumento', () => {
  it('CPF parcial e completo', () => {
    expect(formatCpf('123')).toBe('123')
    expect(formatCpf('1234567')).toBe('123.456.7')
    expect(formatCpf('123456789091')).toBe('123.456.789-09')
  })
  it('documento conforme o tipo', () => {
    expect(formatDocumento('12345678909', 'FISICA')).toBe('123.456.789-09')
    expect(formatDocumento('11222333000181', 'JURIDICA')).toBe('11.222.333/0001-81')
  })
})

describe('formatPlaca', () => {
  it('antiga com hífen, Mercosul sem', () => {
    expect(formatPlaca('abc1234')).toBe('ABC-1234')
    expect(formatPlaca('ABC-1234')).toBe('ABC-1234')
    expect(formatPlaca('abc1d23')).toBe('ABC1D23')
    expect(formatPlaca('ab c')).toBe('ABC')
    expect(formatPlaca('ABC12345')).toBe('ABC-1234')
  })
})

describe('formatDocumento sem tipo', () => {
  it('decide pelo número de dígitos', () => {
    expect(formatDocumento('52998224725')).toBe('529.982.247-25')
    expect(formatDocumento('11222333000181')).toBe('11.222.333/0001-81')
  })
})

describe('formatRg / normalizeRg (RG SP 00.000.000-0, dígito final pode ser X)', () => {
  it('formata enquanto digita', () => {
    expect(formatRg('')).toBe('')
    expect(formatRg('12')).toBe('12')
    expect(formatRg('123')).toBe('12.3')
    expect(formatRg('123456')).toBe('12.345.6')
    expect(formatRg('12345678')).toBe('12.345.678')
    expect(formatRg('123456789')).toBe('12.345.678-9')
    expect(formatRg('1234567890')).toBe('12.345.678-9')
  })
  it('dígito final X (aceita x minúsculo e mostra X); X só no fim', () => {
    expect(formatRg('12345678x')).toBe('12.345.678-X')
    expect(formatRg('12.345.678-X')).toBe('12.345.678-X')
    expect(formatRg('1x2')).toBe('12')
    expect(formatRg('12345678X9')).toBe('12.345.678-X')
  })
  it('RG salvo sem máscara aparece formatado', () => {
    expect(formatRg('39567553-4')).toBe('39.567.553-4')
    expect(formatRg('395675534')).toBe('39.567.553-4')
  })
  it('normalizeRg: só dígitos e X maiúsculo', () => {
    expect(normalizeRg('39.567.553-4')).toBe('395675534')
    expect(normalizeRg('12.345.678-x')).toBe('12345678X')
    expect(normalizeRg('')).toBe('')
  })
})
