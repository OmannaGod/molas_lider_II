import { formatBytes } from '@/lib/format'

describe('formatBytes', () => {
  it('formata em pt-BR', () => {
    expect(formatBytes(500)).toBe('500 B')
    expect(formatBytes(1536)).toBe('1,5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB')
  })
})
