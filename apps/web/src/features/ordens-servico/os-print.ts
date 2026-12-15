import { OBS_ORCAMENTO, type OsDetail } from '@molas/shared'
import { EMPRESA } from '@/config/empresa'
import { formatIsoDateBR } from '@/lib/date'
import { formatDocumento, formatPlaca } from '@/lib/masks'
import { TIPO_PAGAMENTO_LABEL, brl, formatQtd } from './os-format'

const esc = (v: string | null | undefined) =>
  (v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const orDash = (v: string | null | undefined) => (v ? esc(v) : '—')
const field = (label: string, value: string, full = false) =>
  `<div class="f${full ? ' full' : ''}"><span>${label}</span><strong>${value}</strong></div>`

const STYLE = `
  *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;margin:24px}
  header{display:flex;gap:16px;align-items:center;border-bottom:2px solid #111;padding-bottom:12px;margin-bottom:16px}
  header img{width:96px;height:96px;object-fit:contain}header h1{font-size:20px;margin:0 0 4px}header p{margin:2px 0;color:#444}
  h2{font-size:13px;text-transform:uppercase;letter-spacing:.04em;margin:18px 0 6px;border-bottom:1px solid #ccc;padding-bottom:4px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px 16px}.f span{display:block;color:#666;font-size:10px;text-transform:uppercase}
  .f strong{font-weight:600}.full{grid-column:1/-1}table{width:100%;border-collapse:collapse}th,td{padding:5px 6px;border-bottom:1px solid #e5e5e5;text-align:left}
  th{font-size:10px;text-transform:uppercase;color:#555}.r{text-align:right}tfoot td{font-weight:700;border-top:1px solid #999}
  .obs{border:1px dashed #b7791f;color:#92400e;padding:8px 12px;margin-bottom:12px;font-weight:700}
  .empty{color:#777;font-style:italic;padding:6px 0}.totais{margin-left:auto;margin-top:18px;width:280px}
  .totais div{display:flex;justify-content:space-between;padding:3px 0}.totais .total{font-size:15px;font-weight:700;border-top:2px solid #111;margin-top:4px;padding-top:6px}
  .solda{border:1px solid #f97316;color:#c2410c;border-radius:4px;padding:0 4px;font-size:10px}
  @page{margin:12mm}@media print{body{margin:0}}
`

/** HTML completo da impressão da OS/orçamento (empresa, dados, itens, pendências, pagamentos e totais). */
export function osPrintHtml(os: OsDetail, origin: string, hoje: Date): string {
  const titulo = `${os.tipo === 'ORCAMENTO' ? 'Orçamento' : 'Ordem de Serviço'} #${os.numero}`
  const empresa = [
    EMPRESA.razaoSocial && `<p><strong>${esc(EMPRESA.razaoSocial)}</strong></p>`,
    EMPRESA.cnpj && `<p>CNPJ: ${esc(EMPRESA.cnpj)}</p>`,
    ...EMPRESA.telefones.map((t) => `<p>Tel: ${esc(t)}</p>`),
    EMPRESA.endereco && `<p>${esc(EMPRESA.endereco)}</p>`,
  ]
    .filter(Boolean)
    .join('')
  const itens = (rows: OsDetail['servicos'], solda: boolean, vazio: string, subtotal: number) =>
    rows.length === 0
      ? `<p class="empty">${vazio}</p>`
      : `<table><thead><tr><th>Qtd</th><th>Descrição</th>${solda ? '<th>Solda</th>' : ''}<th class="r">Valor unit.</th><th class="r">Valor total</th></tr></thead><tbody>${rows
          .map(
            (i) =>
              `<tr><td>${formatQtd(i.quantidade)}</td><td>${esc(i.descricao)}</td>${solda ? `<td>${i.solda ? '<span class="solda">Solda</span>' : '—'}</td>` : ''}<td class="r">${brl(i.valorUnitario)}</td><td class="r">${brl(i.valorTotal)}</td></tr>`,
          )
          .join('')}</tbody><tfoot><tr><td colspan="${solda ? 4 : 3}">Subtotal</td><td class="r">${brl(subtotal)}</td></tr></tfoot></table>`
  const materiais = os.materiais.map((m) => ({ ...m, solda: false }))

  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${osTituloCurto(os)}</title><style>${STYLE}</style></head><body>
<header>${EMPRESA.brasao ? `<img src="${esc(origin + EMPRESA.brasao)}" alt="${esc(EMPRESA.nome)}">` : ''}<div><h1>${titulo}</h1><p>Emitido em ${esc(hoje.toLocaleDateString('pt-BR'))}</p>${empresa}</div></header>
${os.tipo === 'ORCAMENTO' ? `<div class="obs">OBS: ${esc(OBS_ORCAMENTO)}</div>` : ''}
<h2>Dados da OS</h2><div class="grid">
${field('Nº OS', `#${os.numero}`)}${field('Data', formatIsoDateBR(os.data))}${field('Cliente', esc(os.cliente.nome))}${field('CPF/CNPJ', os.cliente.documento ? formatDocumento(os.cliente.documento) : '—')}
${field('Funcionários', os.funcionarios.length ? esc(os.funcionarios.map((f) => f.nomeCompleto).join(', ')) : '—', true)}
${field('Placa', os.placa ? formatPlaca(os.placa) : '—')}${field('Modelo', orDash(os.modelo))}${field('NF', orDash(os.nf))}${field('NFS', orDash(os.nfs))}${field('Vencimento', os.vencimento ? formatIsoDateBR(os.vencimento) : '—')}
</div>
<h2>Serviços</h2>${itens(os.servicos, true, 'Nenhum serviço', os.totalServicos)}
<h2>Materiais</h2>${itens(materiais, false, 'Nenhum material', os.totalMateriais)}
<h2>Pendências</h2>${
    os.pendencias.length === 0
      ? '<p class="empty">Nenhuma pendência</p>'
      : `<table><thead><tr><th>Descrição</th><th>Data retorno</th></tr></thead><tbody>${os.pendencias.map((p) => `<tr><td>${esc(p.descricao)}</td><td>${formatIsoDateBR(p.dataRetorno)}</td></tr>`).join('')}</tbody></table>`
  }
<h2>Pagamentos</h2>${
    os.pagamentos.length === 0
      ? '<p class="empty">Nenhum pagamento</p>'
      : `<table><thead><tr><th>Tipo</th><th>Parcela</th><th>Vencimento</th></tr></thead><tbody>${os.pagamentos.map((p) => `<tr><td>${TIPO_PAGAMENTO_LABEL[p.tipo]}</td><td>${p.parcelaNumero}/${p.parcelaTotal}</td><td>${p.vencimento ? formatIsoDateBR(p.vencimento) : '—'}</td></tr>`).join('')}</tbody></table>`
  }
<div class="totais"><div><span>Subtotal serviços</span><span>${brl(os.totalServicos)}</span></div><div><span>Subtotal materiais</span><span>${brl(os.totalMateriais)}</span></div>
${os.desconto > 0 ? `<div><span>Desconto</span><span>− ${brl(os.desconto)}</span></div>` : ''}<div class="total"><span>Total</span><span>${brl(os.totalComDesconto)}</span></div></div>
<script>window.onload=function(){window.print()}</script></body></html>`
}

const osTituloCurto = (os: OsDetail) => `${os.tipo === 'ORCAMENTO' ? 'Orçamento' : 'OS'} #${os.numero}`

/** Abre a impressão numa janela nova. Retorna false se o navegador bloquear o pop-up. */
export function imprimirOs(os: OsDetail): boolean {
  const win = window.open('', '_blank')
  if (!win) return false
  win.document.open()
  win.document.write(osPrintHtml(os, window.location.origin, new Date()))
  win.document.close()
  return true
}
