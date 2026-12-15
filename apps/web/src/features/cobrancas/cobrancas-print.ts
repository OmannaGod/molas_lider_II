import type { Cobranca, TipoCobranca } from '@molas/shared'
import { EMPRESA } from '@/config/empresa'
import { formatIsoDateBR } from '@/lib/date'
import { formatPlaca } from '@/lib/masks'
import { STATUS_PAGAMENTO_LABEL, brl } from '@/features/ordens-servico/os-format'

const esc = (v: string | null | undefined) =>
  (v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const dash = (v: string | null | undefined) => (v ? esc(v) : '—')

/** HTML da impressão da tabela de cobranças (o que está filtrado). */
export function cobrancasPrintHtml(rows: Cobranca[], tipo: TipoCobranca, filtros: string, hoje: Date): string {
  const titulo = tipo === 'BOLETO' ? 'Boletos' : 'PIX'
  const total = rows.reduce((s, r) => s + r.valor, 0)
  const body = rows
    .map(
      (r) =>
        `<tr><td>#${r.osCodigo}</td><td>${esc(r.cliente.nome)}</td><td>${dash(r.nf)}</td><td>${dash(r.nfs)}</td><td>${r.placa ? formatPlaca(r.placa) : '—'}</td><td>${dash(r.modelo)}</td><td>${formatIsoDateBR(r.dataOs)}</td><td>${r.parcelaNumero}/${r.parcelaTotal}</td><td>${r.vencimento ? formatIsoDateBR(r.vencimento) : '—'}</td><td class="r">${brl(r.valor)}</td><td>${STATUS_PAGAMENTO_LABEL[r.status]}</td></tr>`,
    )
    .join('')
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Cobranças — ${titulo}</title><style>
body{font-family:Arial,Helvetica,sans-serif;font-size:11px;margin:20px;color:#111}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 10px;color:#555}
table{width:100%;border-collapse:collapse}th,td{padding:4px 5px;border-bottom:1px solid #ddd;text-align:left}th{font-size:9px;text-transform:uppercase;color:#555}
.r{text-align:right}tfoot td{font-weight:700;border-top:1px solid #999}@page{margin:10mm;size:landscape}
</style></head><body><h1>${esc(EMPRESA.nome)} — Cobranças · ${titulo}</h1><p>Emitido em ${hoje.toLocaleDateString('pt-BR')}${filtros ? ` · ${esc(filtros)}` : ''} · ${rows.length} ${rows.length === 1 ? 'parcela' : 'parcelas'}</p>
<table><thead><tr><th>Nº OS</th><th>Cliente</th><th>NF</th><th>NFS</th><th>Placa</th><th>Modelo</th><th>Data OS</th><th>Parcela</th><th>Vencimento</th><th class="r">Valor</th><th>Status</th></tr></thead>
<tbody>${body || '<tr><td colspan="11">Nenhuma cobrança.</td></tr>'}</tbody><tfoot><tr><td colspan="9">Total</td><td class="r">${brl(total)}</td><td></td></tr></tfoot></table>
<script>window.onload=function(){window.print()}</script></body></html>`
}
