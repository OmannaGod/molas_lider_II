import { formatDateBR, maskDateBR, parseDateBR } from '@/lib/date'

describe('parseDateBR', () => {
  it('converte dd/MM/yyyy válido', () => {
    const d = parseDateBR('05/03/2026')!
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2026, 2, 5])
  })
  it('rejeita data inexistente', () => expect(parseDateBR('31/02/2026')).toBeNull())
  it('rejeita incompleta', () => expect(parseDateBR('12/1')).toBeNull())
})

describe('formatDateBR', () => {
  it('formata dd/MM/yyyy', () => expect(formatDateBR(new Date(2026, 0, 9))).toBe('09/01/2026'))
})

describe('maskDateBR', () => {
  it('insere barras enquanto digita', () => {
    expect(maskDateBR('0503')).toBe('05/03')
    expect(maskDateBR('05032026')).toBe('05/03/2026')
    expect(maskDateBR('05/03/20261')).toBe('05/03/2026')
    expect(maskDateBR('ab1')).toBe('1')
  })
})
