# Referência funcional: postomolas (Supabase) → molas_lider

Levantado do código em `C:/Users/Usuario/Desktop/postomolas` (sem DDL das views no repo; fórmulas das views reconstruídas).
Diferenças de propósito no molas_lider: sem `id_oficina` (empresa única); documentos/CPF/CNPJ/CEP/telefone gravados **só com dígitos**
(o front aplica máscara); datas "hoje" em America/Sao_Paulo; status `VENCIDO` calculado (no postomolas nunca foi implementado).

## Clientes (`clientes`)
nome (obrig.), tipo `juridica|fisica` (padrão juridica; trocar limpa documento), documento (CPF/CNPJ), razao_social (obrig. se
juridica, null se fisica), inscricao_estadual, inscricao_municipal, telefone, email, cep, rua, numero, complemento, bairro, cidade,
uf (27 UFs), codigo_municipio_ibge, regime_tributario `simples|presumido|real|null`, simples_nacional, retem_iss, consumidor_final
(bool, padrão false), indicador_ie `1|2|9` (padrão 9). Exclusão física; bloqueada se houver OS. CNPJ com 14 dígitos consulta
dados (nome fantasia/razão, endereço, e-mail, telefone). Lista: busca nome, filtro tipo e cidade, ordem nome, 15 por página.

## Veículos (`veiculos`)
cliente_id, modelo (obrig., maiúsculas), placa (obrig., maiúsculas, **única**). Lista por modelo.

## Funcionários / colaboradores (`funcionarios`)
nome_completo (obrig.), cpf, rg, celular, email, cep, rua, numero, bairro, data_nascimento, ativo (padrão true). Sem exclusão:
só ativar/inativar. OS lista só ativos, por nome. Lista: busca nome/cpf/celular, filtro ativo, 15 por página.

## Documentos (colaboradores e clientes)
Tipos de documento **cadastráveis pelo usuário** (tabelas `funcionarios_doc_tipos` / `clientes_doc_tipos`: nome único ≤ 80;
exclusão bloqueada se houver documento). Documento: dono, tipo, data (obrig., padrão hoje), observacao (≤ 500), nome do arquivo,
chave no storage, tamanho, mime. Documento de cliente pode apontar para uma OS **do mesmo cliente** (`os_numero`).
Lista: 10 por página, ordem data desc, filtro ano / ano+mês; contagem por tipo. Postomolas: 50 MB, qualquer tipo de arquivo.

## Ordens de serviço (`ordens_servico`)
numero (sequencial do banco), tipo `servico|orcamento`, data (obrig., padrão hoje), cliente (obrig., RESTRICT), veiculo_id
(cadastrado) **ou** modelo/placa digitados (digitar limpa veiculo_id), funcionarios (postomolas: jsonb de nomes → aqui N:N com
colaboradores), nf, nfs, vencimento, desconto_tipo `percentual|valor`, desconto_valor (**sempre R$ final**; percentual não é
guardado; não recalcula ao mudar itens). Orçamento→OS: só muda tipo (número, itens e pagamentos ficam). Impressão de orçamento:
"OBS: SUJEITO A ALTERAÇÃO APÓS DESMONTAGEM".

Itens: `os_servicos` (quantidade numeric(10,3) > 0, descricao, valor_unitario > 0, valor_total = qtd × unit, solda bool) e
`os_materiais` (idem sem solda).

Pagamentos (`os_pagamentos`): tipo `pix|boleto|debito|credito|dinheiro`, parcela_numero/parcela_total, vencimento, taxa_percentual,
valor, valor_liquido, status `pendente|pago`.

| forma | linhas | parcela | vencimento | taxa | valor / líquido | status |
|---|---|---|---|---|---|---|
| pix à vista | 1 | 1/1 | null | null | V / V | pago |
| dinheiro | 1 | 1/1 | null | null | V / V | pago |
| pix parcelado, boleto | N | i/N | data de cada parcela (digitada) | null | parcela / parcela | pendente |
| débito | 1 | 1/1 | null | T | V / V − V·T/100 | pendente |
| crédito | **1** | 1/Nc | null | T | V / V − V·T/100 | pendente |

Parcelas: N−1 primeiras = floor(V×100/N)/100; última = V − soma das outras. "Marcar como pago": alterna pendente↔pago.
Total pago = Σ (valor_liquido ?? valor).

Pendências (`os_pendencias`): descricao (obrig.), data_retorno (obrig.), status `pendente|realizado` (alterna).

Lista (`vw_os_completa`): numero, data, cliente (nome, documento), funcionarios, placa, modelo, nf, nfs, vencimento, tipo,
total_servicos, total_materiais, total_geral, desconto_reais, total_com_desconto, tipos_pagamento (distintos). Filtros: aba tipo
(obrig.), data exata **ou** ano+mês (padrão mês atual), placa contém, cliente; ordem numero desc; 15 por página.

## Gráficos
- `vw_os_totais_mensal` por ano: mes, total_os, total_servicos, total_materiais, total_geral, total_com_desconto (desconto = diferença).
- `vw_os_solda_mensal` por ano: mes, total_solda = Σ itens de serviço com solda.

## Cobranças (`vw_cobrancas`)
Linha por pagamento: os_numero, nf, nfs, placa, modelo, cliente_nome, data_os, pagamento_id, tipo, parcela_numero, parcela_total,
vencimento, valor, status. Abas `boleto` / `pix`; só OS do tipo serviço. Filtros: os, nf, nfs, placa, cliente (contém), status,
ano/mês sobre `vencimento ?? data_os`; 20 por página. Gráfico anual por mês de vencimento: pago × pendente.
