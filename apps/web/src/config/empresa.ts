/**
 * Dados da empresa cliente (Molas Líder) exibidos no sistema.
 * A marca do software (omanna) fica em components/brand/omanna-logo.tsx e não muda aqui.
 *
 * CNPJ, endereço e telefone aparecem no detalhe e na impressão da OS.
 * RESERVADO (ainda placeholder): razão social. Campos vazios ('' ou []) não aparecem nas telas e impressões.
 * O brasão (logo 08 "Feixe realista dourado - fundo claro", recortado na arte: 718×441 ≈ 1,63:1) é um arquivo em `public/empresa/`: troque o arquivo mantendo o nome ou ajuste o caminho.
 */
export interface Empresa {
  /** Nome exibido em títulos e textos ("Molas Líder"). */
  nome: string
  /** Nome no logo do menu: primeira parte em verde, segunda em cinza. */
  logoTexto: { destaque: string; resto: string }
  razaoSocial: string
  cnpj: string
  /** Um ou mais telefones; a impressão mostra só os que existirem (hoje: um). */
  telefones: string[]
  endereco: string
  /** Brasão (logo ≈ 1,63:1) do detalhe e da impressão da OS. */
  brasao: string
}

export const EMPRESA: Empresa = {
  nome: 'Molas Líder',
  logoTexto: { destaque: 'Molas', resto: 'Líder' },
  razaoSocial: '',
  cnpj: '65.912.145/0001-04',
  telefones: ['(12) 98170-0249'],
  endereco: 'Rua Taubaté, 36 — Vila Nair — São José dos Campos/SP — CEP 12231-030',
  brasao: '/empresa/brasao.svg',
}
