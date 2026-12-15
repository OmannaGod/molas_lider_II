import { OBS_ORCAMENTO, type OsDetail } from '@molas/shared'
import { EMPRESA } from '@/config/empresa'
import { formatIsoDateBR } from '@/lib/date'
import { formatDocumento, formatPlaca } from '@/lib/masks'
import { TIPO_PAGAMENTO_LABEL, brl, formatQtd, osCodigo } from './os-format'

const esc = (v: string | null | undefined) =>
  (v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const orDash = (v: string | null | undefined) => (v ? esc(v) : '—')
const field = (label: string, value: string) => `<div class="field"><label>${label}</label><span>${value}</span></div>`
const vazio = (cols: number, texto: string) => `<tr><td colspan="${cols}" style="color:#999;text-align:center;padding:12px">${texto}</td></tr>`

const STYLE = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 12px; color: #111; padding: 24px; }
  .section-title { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; color: #555; margin-bottom: 8px; margin-top: 20px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px 20px; margin-bottom: 4px; }
  .grid.wide { grid-template-columns: 1fr; }
  .field label { font-size: 10px; color: #777; display: block; margin-bottom: 2px; }
  .field span { font-size: 12px; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-top: 4px; }
  thead tr { background: #f3f4f6; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; padding: 6px 8px; border-bottom: 1px solid #e5e7eb; }
  td { padding: 6px 8px; border-bottom: 1px solid #f0f0f0; font-size: 11px; }
  .right { text-align: right; }
  .center { text-align: center; }
  .badge-solda { display: inline-block; background: #fff7ed; border: 1px solid #fed7aa; color: #c2410c; border-radius: 9999px; padding: 1px 7px; font-size: 10px; font-weight: 600; }
  tfoot td { font-weight: 700; background: #f9fafb; border-top: 1px solid #e5e7eb; }
  .totals { margin-top: 16px; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
  .totals .row { display: flex; gap: 40px; }
  .totals .row span:last-child { width: 140px; text-align: right; font-weight: 600; }
  .totals .total-row { font-size: 14px; font-weight: 700; border-top: 1px solid #ddd; padding-top: 8px; margin-top: 4px; }
  hr { border: none; border-top: 1px solid #e5e7eb; margin: 16px 0 0; }
  .header { display: flex; align-items: center; gap: 16px; margin-bottom: 4px; }
  .header img { height: 110px; width: 179px; object-fit: contain; flex-shrink: 0; }
  .header-text h1 { font-size: 18px; margin-bottom: 2px; }
  .header-text .subtitle { font-size: 11px; color: #666; }
  .header-info { margin-top: 6px; }
  .header-info .contacts { font-size: 11px; color: #444; margin-bottom: 3px; }
  .header-info .contacts span { margin-right: 16px; }
  .header-info .address { font-size: 12px; color: #777; }
  .obs { margin-top: 10px; border: 1px dashed #f59e0b; border-radius: 8px; padding: 8px 14px; background: #fffbeb; }
  .obs p { font-size: 11px; font-weight: 700; color: #b45309; text-transform: uppercase; letter-spacing: .05em; }
  @media print { body { padding: 16px; } }
`

/** HTML da impressão da OS/orçamento, igual ao postomolas (cabeçalho, dados, itens, pendências, pagamentos e totais). No orçamento, a OBS vai no fim, depois dos totais. */
export function osPrintHtml(os: OsDetail, origin: string, hoje: Date): string {
  const codigo = osCodigo(os)
  const contatos = [EMPRESA.cnpj && `<span>CNPJ: ${esc(EMPRESA.cnpj)}</span>`, ...EMPRESA.telefones.map((t) => `<span>Tel: ${esc(t)}</span>`)].filter(Boolean).join('')
  const servicos = os.servicos
    .map(
      (i) =>
        `<tr><td>${formatQtd(i.quantidade)}</td><td>${esc(i.descricao)}</td><td class="center">${i.solda ? '<span class="badge-solda">Solda</span>' : '—'}</td><td class="right">${brl(i.valorUnitario)}</td><td class="right">${brl(i.valorTotal)}</td></tr>`,
    )
    .join('')
  const materiais = os.materiais
    .map((i) => `<tr><td>${formatQtd(i.quantidade)}</td><td>${esc(i.descricao)}</td><td class="right">${brl(i.valorUnitario)}</td><td class="right">${brl(i.valorTotal)}</td></tr>`)
    .join('')
  const pendencias = os.pendencias.map((p) => `<tr><td>${esc(p.descricao)}</td><td>${p.dataRetorno ? formatIsoDateBR(p.dataRetorno) : '—'}</td></tr>`).join('')
  const pagamentos = os.pagamentos
    .map((p) => `<tr><td>${TIPO_PAGAMENTO_LABEL[p.tipo]}</td><td>${p.parcelaNumero}/${p.parcelaTotal}</td><td>${p.vencimento ? formatIsoDateBR(p.vencimento) : '—'}</td></tr>`)
    .join('')

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8" /><title>${os.tipo === 'ORCAMENTO' ? 'Orçamento' : 'OS'} #${codigo}</title><style>${STYLE}</style></head><body>
<div class="header">
  ${EMPRESA.brasao ? `<img src="${esc(origin + EMPRESA.brasao)}" alt="${esc(EMPRESA.nome)}" />` : ''}
  <div class="header-text">
    <h1>${os.tipo === 'ORCAMENTO' ? 'Orçamento' : 'Ordem de Serviço'} #${codigo}</h1>
    <p class="subtitle">Emitido em ${esc(hoje.toLocaleDateString('pt-BR'))}</p>
    <div class="header-info">
      ${contatos ? `<p class="contacts">${contatos}</p>` : ''}
      ${EMPRESA.endereco ? `<p class="address">${esc(EMPRESA.endereco)}</p>` : ''}
    </div>
  </div>
</div>
<p class="section-title">Dados da OS</p>
<div class="grid">${field('Nº OS', `#${codigo}`)}${field('Data', formatIsoDateBR(os.data))}${field('Cliente', esc(os.cliente.nome))}${field('CPF/CNPJ', os.cliente.documento ? formatDocumento(os.cliente.documento) : '—')}</div>
<div class="grid wide">${field('Funcionários', os.funcionarios.length ? esc(os.funcionarios.map((f) => f.nomeCompleto).join(', ')) : '—')}</div>
<div class="grid">${field('Placa', os.placa ? formatPlaca(os.placa) : '—')}${field('Modelo', orDash(os.modelo))}${field('NF', orDash(os.nf))}${field('NFS', orDash(os.nfs))}${field('Vencimento', os.vencimento ? formatIsoDateBR(os.vencimento) : '—')}</div>
<hr /><p class="section-title">Serviços</p>
<table><thead><tr><th>Qtd</th><th>Descrição</th><th class="center">Solda</th><th class="right">Valor Unit.</th><th class="right">Valor Total</th></tr></thead>
<tbody>${servicos || vazio(5, 'Nenhum serviço')}</tbody><tfoot><tr><td colspan="4" class="right">Subtotal</td><td class="right">${brl(os.totalServicos)}</td></tr></tfoot></table>
<hr /><p class="section-title">Materiais</p>
<table><thead><tr><th>Qtd</th><th>Descrição</th><th class="right">Valor Unit.</th><th class="right">Valor Total</th></tr></thead>
<tbody>${materiais || vazio(4, 'Nenhum material')}</tbody><tfoot><tr><td colspan="3" class="right">Subtotal</td><td class="right">${brl(os.totalMateriais)}</td></tr></tfoot></table>
<hr /><p class="section-title">Pendências</p>
<table><thead><tr><th>Descrição</th><th>Data Retorno</th></tr></thead><tbody>${pendencias || vazio(2, 'Nenhuma pendência')}</tbody></table>
<hr /><p class="section-title">Pagamentos</p>
<table><thead><tr><th>Tipo</th><th>Parcela</th><th>Vencimento</th></tr></thead><tbody>${pagamentos || vazio(3, 'Nenhum pagamento')}</tbody></table>
<div class="totals">
  <div class="row"><span>Subtotal Serviços:</span><span>${brl(os.totalServicos)}</span></div>
  <div class="row"><span>Subtotal Materiais:</span><span>${brl(os.totalMateriais)}</span></div>
  ${os.desconto > 0 ? `<div class="row" style="color:#c2410c"><span>Desconto:</span><span>− ${brl(os.desconto)}</span></div>` : ''}
  <div class="row total-row"><span>Total:</span><span>${brl(os.totalComDesconto)}</span></div>
</div>
${os.tipo === 'ORCAMENTO' ? `<div class="obs"><p>${esc(OBS_ORCAMENTO)}</p></div>` : ''}
<script>window.onload = () => { window.print(); }</script></body></html>`
}

/** Abre a impressão numa janela nova. Retorna false se o navegador bloquear o pop-up. */
export function imprimirOs(os: OsDetail): boolean {
  const win = window.open('', '_blank')
  if (!win) return false
  win.document.open()
  win.document.write(osPrintHtml(os, window.location.origin, new Date()))
  win.document.close()
  return true
}
