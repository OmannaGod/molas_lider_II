# Etapa 2, parte 1: Clientes e Veículos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** API de clientes (campos do postomolas, inclusive fiscais) e veículos por cliente, com CRUD, busca, paginação e consulta CNPJ/CEP.

**Architecture:** Padrão do jb: schemas Zod em `@molas/shared`, service em `apps/api/src/modules/clientes/`, rotas Fastify com
`config.access` por permissão do catálogo, testes de integração com `app.inject` no banco `molas_lider_test` (via pgbouncer).

**Tech Stack:** Fastify 5, Prisma 6.19, Zod 4, Vitest 3, Postgres 16 + pg_trgm.

**Spec:** `docs/specs/postomolas-referencia.md` (seções Clientes e Veículos) + mensagem do Gerente (etapa 2, item 1).

## Global Constraints

- Sem `id_oficina`. IDs `String @id @default(cuid())`.
- Documento (CPF/CNPJ), telefone, CEP gravados **só dígitos**; CPF/CNPJ com DV validado; front aplica máscara.
- Placa: maiúsculas, sem hífen/espaço, **única** no sistema; modelo em maiúsculas.
- Erros no formato `{ error: { code, message, details? } }`; mensagens em português.
- Permissões: `clientes.ver` (GET), `clientes.criar` (POST), `clientes.editar` (PATCH e veículos POST/PATCH/DELETE), `clientes.excluir` (DELETE cliente). `access.any(...)`.
- Listagens: `count` + página em `Promise.all`, sem `$transaction`.

## Review Focus

- Trocar `tipo` de JURIDICA para FISICA sem mandar `razaoSocial`: API grava `razaoSocial = null` (não 400).
- Documento CPF em cliente JURIDICA (ou CNPJ em FISICA): 400 em `documento`.
- Placa repetida em outro cliente (inclusive "abc-1234" vs "ABC1234"): 409 `PLACA_IN_USE`.
- Busca com `%`/`_`: tratada como texto (Prisma `contains` escapa).
- Excluir cliente com veículos: apaga os veículos junto (cascade); com OS (parte 3): 409 `CLIENTE_HAS_OS`.

---

### Task 1: Schemas compartilhados (shared)

**Files:** Modify `packages/shared/src/br.ts`, `packages/shared/src/errors.ts`, `packages/shared/src/index.ts`; Create `packages/shared/src/clientes.ts`, `packages/shared/src/lookup.ts`; Test `packages/shared/test/clientes.test.ts`.

**Interfaces — Produces:** `isValidCpf(v)`, `placaSchema` (normaliza), `TIPOS_CLIENTE = ["FISICA","JURIDICA"]`, `REGIMES_TRIBUTARIOS = ["SIMPLES","PRESUMIDO","REAL"]`,
`createClienteSchema`, `updateClienteSchema` (parcial), `listClientesQuerySchema` (`page,pageSize,search,tipo?,cidade?`; padrão pageSize 15),
`clienteSchema` (+ `veiculos: Veiculo[]` no detalhe, `veiculosCount` na lista), `clienteListResponseSchema`,
`createVeiculoSchema {modelo, placa}`, `updateVeiculoSchema`, `veiculoSchema {id, clienteId, modelo, placa, createdAt}`,
`cnpjLookupSchema`, `cepLookupSchema`, `cnpjParamsSchema`, `cepParamsSchema`; `ERROR_CODES.PLACA_IN_USE`, `CLIENTE_HAS_OS`, `CNPJ_NOT_FOUND`, `CNPJ_LOOKUP_FAILED`, `CEP_NOT_FOUND`, `CEP_LOOKUP_FAILED`.

- [ ] Testes: CPF válido/ inválido (DV, repetidos); create normaliza (`documento "123.456.789-09"` → dígitos, vazios → null, `uf "sp"` → `"SP"`, defaults `tipo JURIDICA, simplesNacional/retemIss/consumidorFinal false, indicadorIe 9`); JURIDICA sem razaoSocial → erro em `razaoSocial`; FISICA força `razaoSocial null`; documento 11 dígitos em JURIDICA → erro `documento`; `indicadorIe 3` → erro; `codigoMunicipioIbge` 7 dígitos; placa `" abc-1d23 "` → `"ABC1D23"`, placa < 7 → erro; modelo maiúsculo.
- [ ] Rodar e ver falhar; implementar; rodar verde; typecheck.

### Task 2: Modelos Prisma + migration

**Files:** Modify `apps/api/prisma/schema.prisma`, `apps/api/test/helpers.ts` (TRUNCATE inclui `veiculo`, `cliente`); Create migration `prisma/migrations/<ts>_clientes_veiculos/migration.sql` (via `migrate diff --from-migrations ... --to-schema-datamodel` com shadow DB **descartável** `molas_shadow`, nunca o de teste).

- `Cliente` (`@@map("cliente")`): campos da spec em camelCase; `tipo TipoCliente @default(JURIDICA)`, `regimeTributario RegimeTributario?`, `indicadorIe Int @default(9)`, varchar com limites (nome 150, razaoSocial 150, documento 14, ie/im 30, telefone 11, email 150, cep 8, rua 150, numero 20, complemento 100, bairro 100, cidade 100, uf Char(2), codigoMunicipioIbge 7); índices: `[nome]`, GIN trgm em `nome`, `razaoSocial`, `documento`; `[tipo, nome]`.
- `Veiculo` (`@@map("veiculo")`): `clienteId` FK `onDelete: Cascade`, `modelo` varchar 60, `placa` varchar 7 `@unique`; índice `[clienteId, modelo]`, GIN trgm em `placa`.
- [ ] Migration aplicada em dev (`pnpm db:deploy`) e drift zero.

### Task 3: Service + rotas de clientes

**Files:** Create `apps/api/src/modules/clientes/service.ts`, `apps/api/src/routes/clientes.ts`; Modify `apps/api/src/app.ts`; Test `apps/api/test/clientes.test.ts`.

**Produces:** `listClientes(prisma, query)`, `getCliente(prisma, id)`, `createCliente(prisma, data)`, `updateCliente(prisma, id, patch)`, `deleteCliente(prisma, id)`.
Rotas: `GET /api/clientes`, `GET /api/clientes/:id`, `POST /api/clientes`, `PATCH /api/clientes/:id`, `DELETE /api/clientes/:id`.

- [ ] Testes: 401/403 por permissão (ver só lê; criar não edita); CRUD feliz; lista ordenada por nome, `search` casa nome, razão social, documento (dígitos, mesmo com máscara na busca) e placa de veículo; filtros `tipo` e `cidade` (contém, sem caixa); `veiculosCount`; PATCH tipo→FISICA zera razaoSocial; PATCH validando regra JURIDICA com valor atual (sem razaoSocial no banco e no patch → 400); 404s; DELETE cascata dos veículos.
- [ ] Implementar; verde.

### Task 4: Rotas de veículos

**Files:** Modify `apps/api/src/modules/clientes/service.ts`, `apps/api/src/routes/clientes.ts`; Test `apps/api/test/veiculos.test.ts`.

Rotas: `GET /api/clientes/:id/veiculos` (ordem modelo), `POST /api/clientes/:id/veiculos`, `PATCH /api/veiculos/:id`, `DELETE /api/veiculos/:id`.
- [ ] Testes: placa normalizada; duplicada (outro formato) → 409 `PLACA_IN_USE` com `details.path = "placa"`; P2002 de corrida também vira 409; cliente inexistente 404; permissões (`clientes.ver` lista, `clientes.editar` escreve).
- [ ] Implementar; verde.

### Task 5: Consulta CNPJ/CEP

**Files:** Create `apps/api/src/modules/lookup/service.ts` (porta de `jb_peixaria/apps/api/src/modules/suppliers/lookup.ts`), `apps/api/src/routes/lookup.ts`; Modify `apps/api/src/app.ts` (decorate `lookup`, opções `lookupFetch`/`lookupTimeoutMs` no `buildApp`); Test `apps/api/test/lookup.test.ts` (fetch falso).

Rotas: `GET /api/lookup/cnpj/:cnpj` e `GET /api/lookup/cep/:cep`, `access.any(CLIENTES_CRIAR, CLIENTES_EDITAR)`. CNPJ devolve também `existingClienteId` (cliente com esse documento ou null).
- [ ] Testes: dados mapeados; 404 `CNPJ_NOT_FOUND`/`CEP_NOT_FOUND`; falha/timeout → 502 `*_LOOKUP_FAILED`; CNPJ inválido 400; cache.
- [ ] Implementar; verde.

### Task 6: Contrato + entrega

- [ ] `apps/api/API.md`: seção Clientes/Veículos/Consulta (payloads, filtros, erros, permissões).
- [ ] typecheck + testes completos (`pnpm --config.verify-deps-before-run=false ...`).
- [ ] Commit `feat(api): clientes e veículos`; `atlas send` ao Frontend e ao Gerente.
