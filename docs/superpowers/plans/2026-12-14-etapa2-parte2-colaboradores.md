# Etapa 2, parte 2: Colaboradores e documentos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** cadastro de colaboradores (campos do postomolas, sem exclusão) e documentos com arquivo (RustFS) para colaboradores e
clientes, com tipos de documento cadastráveis.

**Architecture:** schemas em `@molas/shared` (`dates.ts`, `fields.ts`, `colaboradores.ts`, `documentos.ts`); tabela única
`documento` com `escopo` (COLABORADOR|CLIENTE) e dono (`colaboradorId` xor `clienteId`, CHECK no banco); `doc_tipo` com
`(escopo, nome)` único. Upload reaproveita `receiveUploads` (campos multipart antes dos arquivos; 1 documento por arquivo).
Rotas por escopo geradas por fábrica (`documentoRoutes`), permissões do módulo dono.

**Spec:** `docs/specs/postomolas-referencia.md` (Funcionários, Documentos).

## Global Constraints
- Sem exclusão de colaborador (só `ativo`). CPF/celular/CEP só dígitos. `data` do documento padrão = hoje em America/Sao_Paulo.
- Tipos de arquivo/limite: os da infra de anexos (PDF, PNG, JPEG, XLSX, XLSM; 10 MB) — postomolas aceitava qualquer tipo até 50 MB.
- Permissões: `ver` lê/baixa; `criar` cria colaborador; `editar` edita/ativa, envia e edita documento, cria/renomeia tipo;
  `excluir` apaga documento e tipo.

## Review Focus
- Tipo de documento de outro escopo (tipo de cliente em doc de colaborador): 400 em `tipoId`.
- Excluir tipo com documentos: 409 `DOC_TIPO_IN_USE`; nome repetido (sem caixa) no mesmo escopo: 409 `DOC_TIPO_EXISTS`.
- Campos inválidos no multipart: 400 e nada sobe/fica no storage.
- Documento de outro dono pela URL (`/colaboradores/A/documentos/<doc de B>`): 404.
- Excluir cliente apaga os documentos e os arquivos no storage.

### Task 1: shared — `todaySP`, `isoDateSchema`, schemas de colaborador e documentos (+ testes)
### Task 2: Prisma — `Colaborador`, `DocTipo`, `Documento` + migration (collation pt-BR; CHECK de dono)
### Task 3: colaboradores — service/rotas/testes (`/api/colaboradores`, `/api/colaboradores/ativos`)
### Task 4: documentos — tipos + documentos por escopo (upload, lista com `porTipo`, filtros ano/mês/tipo, PATCH, download, DELETE) + testes
### Task 5: API.md, verificação completa, commit, avisos
