import type { StatusPagamento, TipoOs, TipoPagamento } from '@molas/shared'
import { formatBRL } from '@/lib/money'

/** Número da API (R$, 2 casas) → "R$ 1.234,56". */
export const brl = (n: number) => formatBRL(n.toFixed(2))

/** Número → decimal string do CurrencyInput ("1234.56"); 0/undefined → "". */
export const toDecimal = (n: number | null | undefined) => (n ? n.toFixed(2) : '')

/** Decimal string do CurrencyInput → número (vazio = 0). */
export const fromDecimal = (s: string) => (s.trim() ? Number(s) : 0)

/** Quantidade (até 3 casas) em pt-BR: 1 → "1", 1.5 → "1,5". */
export const formatQtd = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 3 })

export const TIPO_OS_LABEL: Record<TipoOs, string> = { SERVICO: 'Serviço', ORCAMENTO: 'Orçamento' }

/**
 * Código da OS "AAAA-NNNN": ano da data da OS + número com 4 dígitos (a API manda em `codigo`;
 * sem ele, calcula pela mesma regra).
 */
export function osCodigo(os: { numero: number; data?: string; codigo?: string | null }): string {
  if (os.codigo) return os.codigo
  return `${os.data?.slice(0, 4) ?? ''}-${String(os.numero).padStart(4, '0')}`
}

/** "OS #2026-0012" ou "Orçamento #2026-0012". */
export const osTitulo = (tipo: TipoOs, codigo: string) => `${tipo === 'ORCAMENTO' ? 'Orçamento' : 'OS'} #${codigo}`

export const TIPO_PAGAMENTO_LABEL: Record<TipoPagamento, string> = {
  PIX: 'PIX',
  BOLETO: 'Boleto',
  DEBITO: 'Débito',
  CREDITO: 'Crédito',
  DINHEIRO: 'Dinheiro',
}

/** Cores dos badges de forma de pagamento (postomolas). */
export const TIPO_PAGAMENTO_CLASS: Record<TipoPagamento, string> = {
  PIX: 'border-teal-200 bg-teal-50 text-teal-700',
  BOLETO: 'border-blue-200 bg-blue-50 text-blue-700',
  DEBITO: 'border-violet-200 bg-violet-50 text-violet-700',
  CREDITO: 'border-amber-200 bg-amber-50 text-amber-700',
  DINHEIRO: 'border-emerald-200 bg-emerald-50 text-emerald-700',
}

export const STATUS_PAGAMENTO_LABEL: Record<StatusPagamento, string> = { PENDENTE: 'Pendente', PAGO: 'Pago', VENCIDO: 'Vencido' }

export const STATUS_PAGAMENTO_CLASS: Record<StatusPagamento, string> = {
  PENDENTE: 'border-warning/40 bg-warning/10 text-warning',
  PAGO: 'border-success/40 bg-success/10 text-success',
  VENCIDO: 'border-danger/40 bg-danger/10 text-danger',
}

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Eixo Y compacto: 1500 → "1,5 mil". */
export function abreviarBRL(n: number): string {
  if (Math.abs(n) < 1000) return String(Math.round(n))
  return `${(n / 1000).toFixed(1).replace('.', ',')} mil`
}
