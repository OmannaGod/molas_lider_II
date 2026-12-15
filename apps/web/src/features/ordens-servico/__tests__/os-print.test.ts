import { OBS_ORCAMENTO } from '@molas/shared'
import { osPrintHtml } from '@/features/ordens-servico/os-print'
import { osDetail } from './fixtures'

const hoje = new Date(2026, 11, 14)

describe('osPrintHtml', () => {
  it('OS: empresa, dados, itens, totais; pagamentos sem valores', () => {
    const html = osPrintHtml(osDetail(), 'http://x', hoje)
    expect(html).toContain('Ordem de Serviço #2026-0012')
    expect(html).toContain('Emitido em 14/12/2026')
    expect(html).toContain('CNPJ: 65.912.145/0001-04')
    expect(html).toContain('http://x/empresa/brasao.svg')
    expect(html).toContain('Troca de feixe')
    expect(html).toContain('Reapertar mola traseira')
    expect(html).toContain('− R$ 50,00')
    expect(html).not.toContain(OBS_ORCAMENTO)
  })

  it('orçamento mostra a observação; texto do usuário é escapado', () => {
    const html = osPrintHtml(osDetail({ tipo: 'ORCAMENTO', modelo: '<script>x</script>' }), '', hoje)
    expect(html).toContain('Orçamento #2026-0012')
    expect(html).toContain(OBS_ORCAMENTO)
    expect(html).not.toMatch(/OBS:\s*OBS:/)
    expect(html.indexOf(OBS_ORCAMENTO)).toBeGreaterThan(html.indexOf('<div class="row total-row">'))
    expect(html).toContain('&lt;script&gt;x&lt;/script&gt;')
  })
})
