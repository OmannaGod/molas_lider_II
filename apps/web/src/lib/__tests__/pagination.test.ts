import { clampPage, pageRange, rangeLabel, totalPages } from '@/lib/pagination'

describe('pageRange', () => {
  it('uma página', () => expect(pageRange(1, 1)).toEqual([1]))
  it('poucas páginas sem reticências', () => expect(pageRange(2, 5)).toEqual([1, 2, 3, 4, 5]))
  it('meio com reticências dos dois lados', () =>
    expect(pageRange(5, 10)).toEqual([1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]))
  it('começo', () => expect(pageRange(1, 10)).toEqual([1, 2, 3, 'ellipsis', 10]))
  it('fim', () => expect(pageRange(10, 10)).toEqual([1, 'ellipsis', 8, 9, 10]))
  it('não usa reticências para pular uma só página', () => expect(pageRange(4, 10)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 10]))
})

describe('rangeLabel', () => {
  it('formata intervalo', () => expect(rangeLabel(2, 20, 95)).toBe('Mostrando 21–40 de 95'))
  it('última página parcial', () => expect(rangeLabel(5, 20, 95)).toBe('Mostrando 81–95 de 95'))
  it('vazio', () => expect(rangeLabel(1, 20, 0)).toBe('Nenhum registro'))
})

describe('totalPages / clampPage', () => {
  it('total de páginas mínimo 1', () => {
    expect(totalPages(0, 20)).toBe(1)
    expect(totalPages(41, 20)).toBe(3)
  })
  it('clampPage limita ao intervalo válido', () => {
    expect(clampPage(9, 41, 20)).toBe(3)
    expect(clampPage(0, 41, 20)).toBe(1)
  })
})
