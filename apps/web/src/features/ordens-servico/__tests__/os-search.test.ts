import { hojeSP, osSearchSchema, periodo } from '@/features/ordens-servico/os-search'

describe('osSearchSchema', () => {
  it('data inexistente na URL é descartada', () => {
    expect(osSearchSchema.parse({ data: '2026-02-31' }).data).toBeUndefined()
    expect(osSearchSchema.parse({ data: '2026-02-28' }).data).toBe('2026-02-28')
  })
})

describe('hojeSP / periodo', () => {
  it('usa o dia em São Paulo (00:30 UTC de 1º/jan ainda é 31/dez em SP)', () => {
    expect(hojeSP(new Date('2027-01-01T00:30:00Z'))).toEqual({ ano: 2026, mes: 12 })
    expect(periodo({}, { ano: 2026, mes: 12 })).toEqual({ ano: 2026, mes: 12 })
    expect(periodo({ data: '2026-12-05', ano: 2025 })).toEqual({ data: '2026-12-05' })
  })
})
