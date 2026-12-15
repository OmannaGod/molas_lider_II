# API Molas Líder: contrato

Base URL (dev): `http://localhost:3333` (no front: `import.meta.env.VITE_API_URL`).
Tudo é JSON. A autenticação usa **cookie de sessão httpOnly** (`better-auth.session_token`; em produção, `__Secure-better-auth.session_token`).
Toda chamada do front precisa de `credentials: "include"`.

CORS: só a origem `WEB_URL` (dev: `http://localhost:5173`), com `credentials: true`.

---

## Formato de erro (rotas próprias da API)

```json
{ "error": { "code": "STRING", "message": "texto legível", "details": "opcional" } }
```

| Status | `code` | Quando |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body/query/params inválidos (Zod). `details`: `[{ path, message }]` |
| 400 | `BAD_REQUEST` | JSON malformado e outros 400 do Fastify |
| 401 | `UNAUTHORIZED` | Sem sessão, ou sessão expirada/inválida |
| 403 | `FORBIDDEN` | Logado, mas sem a permissão exigida |
| 404 | `NOT_FOUND` | Rota ou registro inexistente |
| 409 | `CONFLICT` | Registro duplicado (`details.target` = campos) |
| 429 | `RATE_LIMITED` | Limite de requisições (também em `/api/auth/sign-in/email`) |
| 500 | `INTERNAL_ERROR` | Erro inesperado (sem detalhes nem stack) |

Tipos em `@molas/shared`: `ApiError`, `apiErrorSchema`, `ERROR_CODES`.

> **Exceção:** as rotas `/api/auth/*` (Better Auth) respondem erro no formato do próprio Better Auth:
> `{ "message": "...", "code": "INVALID_EMAIL_OR_PASSWORD" }`. O `authClient` já entende esse formato (`error.code`, `error.message`, `error.status`).
> Rota inexistente em `/api/auth/*` responde 404 no formato padrão.
> Só o **429** do sign-in vem no formato padrão (`error.error.code === "RATE_LIMITED"`), porque o limite é aplicado pela API antes do Better Auth.

---

## Rate limit

- Global: 300 req/min por IP.

### Proteção do login contra força bruta (`POST /api/auth/sign-in/email`)

As duas camadas valem juntas e ficam no **Postgres**, sobrevivendo a restart da API. O limite global de 300 req/min não se aplica ao login, que já tem estas regras:

| Camada | Regra (padrões do `.env`) |
|---|---|
| Por conta | **5 falhas seguidas** no mesmo e-mail bloqueiam aquele e-mail por **15 min**. Se repetir: 30 min, 1 h... até **24 h** (`LOGIN_ACCOUNT_MAX_FAILURES`, `LOGIN_LOCK_BASE_MINUTES`, `LOGIN_LOCK_MAX_MINUTES`). Login certo zera. Admin trocando a senha do usuário (`PATCH /api/users/:id/password`) desbloqueia |
| Por IP | **20 tentativas em 15 min** por IP, com qualquer e-mail (`LOGIN_IP_MAX_ATTEMPTS`, `LOGIN_IP_WINDOW_MINUTES`) |

Resposta de bloqueio, igual para e-mail existente ou não:

```
HTTP 429
Retry-After: 873            (segundos; liberado no CORS via Access-Control-Expose-Headers)
{ "error": { "code": "RATE_LIMITED", "message": "Muitas tentativas. Tente novamente em 15 minutos." } }
```

O front deve mostrar a `message` e desabilitar o botão até o fim do `Retry-After`.

**Recuperação (ex.: admin bloqueado):** `pnpm login:unlock <email>` na raiz remove o bloqueio daquele e-mail. Precisa de acesso ao servidor ou ao banco.
Tentativas concorrentes são reservadas de forma atômica antes de testar a senha: uma rajada em paralelo não passa dos limites.
Com a conta bloqueada, **até a senha certa recebe 429**. Usuário inativo com senha certa (403 `USER_INACTIVE`) não conta como falha.
Log de segurança (`warn`): cada falha, cada bloqueio e cada tentativa barrada, com IP e e-mail. A senha nunca é logada nem gravada.

**IP real (`TRUST_PROXY`):** o IP vem do socket, a menos que `TRUST_PROXY` no `.env` diga em quais proxies confiar para `X-Forwarded-For`:
- `false` (padrão): API exposta direto. O XFF é ignorado, então não dá para forjar IP.
- `1`: atrás de **um** proxy reverso (nginx, Caddy, load balancer) que anexa o IP do cliente. Use o número de hops reais.
- lista de IPs/CIDRs (`10.0.0.0/8`): só confia em XFF vindo desses proxies.
- Nunca use `true` com a API acessível sem o proxy: qualquer cliente forjaria o IP e burlaria o limite por IP.

---

## Autenticação (Better Auth, montado em `/api/auth/*`)

O cadastro público está **desligado**: só o admin cria usuários (fase futura).

### Cliente no front

```ts
// apps/web/src/lib/auth-client.ts
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_API_URL, // http://localhost:3333
  basePath: "/api/auth",                 // padrão do Better Auth; deixe explícito
  fetchOptions: { credentials: "include" },
});
```

Use a mesma versão major da API: `better-auth@^1.7`.

### Login: `POST /api/auth/sign-in/email`

```ts
const { data, error } = await authClient.signIn.email({ email, password });
// valide antes com loginSchema (@molas/shared): e-mail com trim+lowercase, senha de 8 a 128 caracteres
```

Body: `{ "email": string, "password": string, "rememberMe"?: boolean }`. A API faz trim+lowercase no e-mail.

| Resultado | Status | Corpo |
|---|---|---|
| OK | 200 | `{ redirect: false, token, user: { id, name, email, emailVerified, image, createdAt, updatedAt, roleId } }` + `Set-Cookie` |
| Credenciais erradas | 401 | `{ code: "INVALID_EMAIL_OR_PASSWORD", message }` |
| E-mail inválido | 400 | `{ code: "INVALID_EMAIL", message }` |
| Usuário inativo (senha certa) | 403 | `{ code: "USER_INACTIVE", message: "Usuário inativo. Fale com o administrador." }` |
| Muitas tentativas / conta bloqueada | 429 + `Retry-After` | `{ error: { code: "RATE_LIMITED", message: "Muitas tentativas. Tente novamente em X minutos." } }` |

Mensagem sugerida na UI para 401: "E-mail ou senha inválidos". Não diga qual dos dois está errado.

> **Regra do usuário (default-deny):** o login (`POST /api/auth/sign-in/email`) é a **única** rota pública da API. Todas as outras exigem sessão válida de usuário ativo. Sem sessão, respondem 401 `UNAUTHORIZED` no formato padrão.

### Sessão: `GET /api/auth/get-session` (exige sessão)

`authClient.useSession()` / `authClient.getSession()`. Com sessão: `{ session, user }`. **Sem sessão: 401** (antes vinha `null`): trate como deslogado.
Para grupo e permissões use **`GET /api/me`**, que é o recomendado para o guard de rotas.

### Logout: `POST /api/auth/sign-out` (exige sessão)

`await authClient.signOut()`. Apaga o cookie e invalida a sessão no banco.

### Demais endpoints do Better Auth: **bloqueados**

Qualquer outro `/api/auth/*` (sign-up, update-user, change-password, change-email, list-sessions, revoke-session...) responde **401 sem sessão e 404 com sessão**. O usuário não troca o próprio nome, e-mail ou senha por ali: quem faz isso é o admin, em `/api/users`.

Sessão: dura 7 dias, renovada 1x/dia com uso (`/api/me`, rotas protegidas e `get-session` reenviam o cookie renovado).

Proteção CSRF: requisições POST do Better Auth com cookie exigem header `Origin` = `WEB_URL` (o navegador manda sozinho; senão 403).

---

## Rotas da API

### `GET /api/health` (sessão + grupo Administrador)

200 `{ "status": "ok", "time": "ISO-8601" }` · 401 sem sessão · 403 para quem não é admin. Nenhuma infra depende dele hoje: o compose não tem healthcheck da API.

### `GET /api/me` (autenticada)

```ts
const res = await fetch(`${import.meta.env.VITE_API_URL}/api/me`, { credentials: "include" });
```

200 (`MeResponse` / `meResponseSchema` de `@molas/shared`):

```json
{
  "user": { "id": "uuid", "name": "Administrador", "email": "admin@..." },
  "group": { "id": "cuid", "name": "Administrador", "isSystem": true },
  "role": { "key": "ADMIN", "name": "Administrador" },
  "permissions": ["clientes.ver", "grupos.ver", "usuarios.ver"],
  "isAdmin": true
}
```

- **`isAdmin`**: `true` se o usuário é do grupo Administrador. **Só admin acessa Usuários, Grupos e Permissões**: use isso para mostrar esses menus.
- `group` pode ser **`null`** (usuário sem grupo). Nesse caso `permissions` vem `[]`.
- `role` está **deprecated** (Fase 1) e espelha `group` (`key` interna + `name`). Use `group`.
- 401 `UNAUTHORIZED` sem sessão. O front deve mandar para `/login`.

Use `permissions` para mostrar ou esconder menus. Compare com as constantes de `@molas/shared`:
`PERMISSIONS.CLIENTES_VER` (`"clientes.ver"`), `PERMISSIONS.USUARIOS_VER` (`"usuarios.ver"`).
O backend sempre revalida: esconder um menu no front não substitui a checagem do servidor.

### `GET /api/admin/ping` (permissão `usuarios.ver`)

Rota de prova do controle de acesso.
200 `{ "pong": true }` · 401 sem sessão · 403 `FORBIDDEN` sem a permissão.

---

## Usuários e Grupos

"Grupo" = conjunto de permissões. Cada usuário pertence a **um** grupo (`groupId`).
Schemas e tipos: tudo em `@molas/shared` (`createUserSchema`, `updateUserSchema`, `setUserPasswordSchema`,
`listUsersQuerySchema`, `userSchema`, `createGroupSchema`, `updateGroupSchema`, `groupSchema`,
`permissionCatalogResponseSchema`, `paginationQuerySchema`, `ERROR_CODES`, `PERMISSIONS`). Reuse no formulário.

### Permissões

Chave = `<modulo>.<acao>`, ações `ver`, `criar`, `editar`, `excluir`, para os módulos:

| Módulo | Rótulo | Rotas |
|---|---|---|
| `ordens_servico` | Ordens de serviço e orçamentos | `/api/ordens-servico/*` (ver seção Ordens de serviço) |
| `cobrancas` | Cobranças | `/api/cobrancas/*` (ver seção Cobranças) |
| `clientes` | Clientes e veículos | `/api/clientes/*` (inclusive documentos), `/api/veiculos/*`, `/api/lookup/*` (ver seções Clientes e Documentos) |
| `colaboradores` | Colaboradores e arquivos | `/api/colaboradores/*` (ver seção Colaboradores e Documentos) |
| `fornecedores` | Fornecedores (Compras) | `/api/fornecedores/*` (ver seção Fornecedores); consulta CNPJ/CEP |
| `usuarios` | Usuários | `/api/users/*` (ver: GET; criar: POST; editar: PATCH e senha; excluir: DELETE) |
| `grupos` | Grupos e permissões | `/api/groups/*` (ver: GET e `GET /api/permissions`; criar/editar/excluir) |

Constantes: `PERMISSIONS.USUARIOS_VER`, `PERMISSIONS.CLIENTES_CRIAR` etc. em `@molas/shared`.

> **Regra do usuário:** `/api/users/*`, `/api/groups/*` e `/api/permissions` exigem **ser do grupo Administrador** (`/api/me` → `isAdmin`), além da permissão. Os demais recebem **403 `FORBIDDEN`**, mesmo que tenham as permissões `usuarios.*` / `grupos.*`.

`GET /api/groups` e `GET /api/groups/:id` aceitam `grupos.ver` OU `usuarios.ver` (de um admin; a tela de usuários escolhe o grupo).
O grupo de sistema "Administrador" tem **sempre todas** as permissões do catálogo, inclusive as que forem criadas depois.

### Listagem paginada (padrão)

Query: `?page=1&pageSize=20&search=texto` (`page` >= 1, padrão 1; `pageSize` 1..100, padrão 20; `search` opcional).
Resposta:

```json
{ "data": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 } }
```

`totalPages` = 0 quando `total` = 0. Página além do fim devolve `data: []` (não é erro).

### Usuários (permissões `usuarios.*`)

`User`:

```json
{
  "id": "uuid", "name": "Maria", "email": "maria@molas.local", "active": true,
  "group": { "id": "cuid", "name": "Garçons", "isSystem": false },
  "createdAt": "ISO", "updatedAt": "ISO"
}
```

Senha ou hash **nunca** aparecem. `group` pode ser `null` (usuário sem grupo).

| Método e rota | Body | Sucesso |
|---|---|---|
| `GET /api/users?page&pageSize&search&groupId` | — | 200 paginado de `User`. `search` busca em nome e e-mail (sem diferenciar maiúsculas); `groupId` filtra; ordena por nome |
| `GET /api/users/:id` | — | 200 `User` · 404 |
| `POST /api/users` | `{ name, email, password, groupId }` | 201 `User` |
| `PATCH /api/users/:id` | qualquer parte de `{ name, email, groupId, active }` | 200 `User` |
| `PATCH /api/users/:id/password` | `{ password }` | 204 (derruba as sessões desse usuário) |
| `DELETE /api/users/:id` | — | 204 (remove o usuário e as sessões) |

Regras:
- `password`: 8 a 128 caracteres. `email`: único, trim + lowercase. `groupId` precisa existir (senão 400 `VALIDATION_ERROR`, `details[].path = "groupId"`).
- `active: false` → o usuário não loga mais (login dá 403 `USER_INACTIVE`) e as sessões abertas caem na hora. `active: true` reativa.
- Trocar o e-mail ou desativar **não** muda a senha.
- **Só administrador mexe em administrador:** quem tem permissões `usuarios.*` mas não é do grupo Administrador recebe **403 `FORBIDDEN`** ao tentar colocar alguém (inclusive a si mesmo) no grupo Administrador, criar usuário nesse grupo, ou editar, desativar, trocar a senha ou excluir um administrador. Na UI, esconda essas ações para quem não é admin (`/api/me` → `group.isSystem`).
- Trocar a própria senha por `PATCH /api/users/:id/password` também derruba a sessão atual: o front deve mandar para o login.

Erros 409 (no formato padrão; `message` em português, pode mostrar direto na UI):

| `code` | Quando |
|---|---|
| `EMAIL_IN_USE` | E-mail já usado por outro usuário (POST/PATCH) |
| `CANNOT_DELETE_SELF` | DELETE no próprio usuário |
| `CANNOT_DEACTIVATE_SELF` | `active: false` no próprio usuário |
| `CANNOT_LEAVE_ADMIN_GROUP` | Admin tentando tirar a si mesmo do grupo Administrador |
| `LAST_ADMIN` | A operação deixaria o sistema sem nenhum administrador ativo (excluir, desativar ou mudar de grupo o último) |

### Grupos

`Group`:

```json
{
  "id": "cuid", "name": "Recepção", "description": "Atendimento no balcão",
  "isSystem": false, "permissions": ["clientes.ver"], "userCount": 3,
  "createdAt": "ISO", "updatedAt": "ISO"
}
```

| Método e rota | Permissão | Body | Sucesso |
|---|---|---|---|
| `GET /api/groups?page&pageSize&search` | `grupos.ver` ou `usuarios.ver` | — | 200 paginado de `Group`, busca por nome, ordena por nome |
| `GET /api/groups/:id` | `grupos.ver` ou `usuarios.ver` | — | 200 `Group` · 404 |
| `POST /api/groups` | `grupos.criar` | `{ name, description?, permissions? }` | 201 `Group` |
| `PATCH /api/groups/:id` | `grupos.editar` | qualquer parte de `{ name, description, permissions }` | 200 `Group` |
| `DELETE /api/groups/:id` | `grupos.excluir` | — | 204 |

Regras:
- `name`: 2 a 60 caracteres, único sem diferenciar maiúsculas. `description`: até 255 caracteres, ou `null`.
- `permissions`: só chaves do catálogo (chave desconhecida dá 400 `VALIDATION_ERROR`). Duplicatas são ignoradas. No PATCH, a lista **substitui** a anterior.

Erros 409:

| `code` | Quando |
|---|---|
| `GROUP_NAME_IN_USE` | Já existe grupo com esse nome |
| `GROUP_HAS_USERS` | DELETE de grupo com usuários (`details.userCount`) |
| `SYSTEM_GROUP_PROTECTED` | Excluir, renomear ou mudar permissões do grupo Administrador (`description` pode ser editada) |

### `GET /api/permissions` (permissão `grupos.ver`)

Catálogo para montar os checkboxes, agrupado por módulo, na ordem de exibição:

```json
{
  "modules": [
    { "module": "ordens_servico", "label": "Ordens de serviço e orçamentos", "permissions": [
      { "key": "ordens_servico.ver", "label": "Acessar ordens de serviço e orçamentos (criar, editar, pagamentos, converter, imprimir, excluir)" }
    ] },
    "... cobrancas, clientes, colaboradores, fornecedores, usuarios, grupos (mesma forma)"
  ]
}
```

O catálogo vem do código (`PERMISSION_CATALOG` em `@molas/shared`), não é editável pela tela.

### Erros comuns de usuários e grupos

400 `VALIDATION_ERROR` (com `details`) · 401 `UNAUTHORIZED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 409 (tabelas acima).

---

## Clientes e veículos

Cadastro único (sem multi-empresa). **Documento (CPF/CNPJ), telefone e CEP trafegam e são gravados só com dígitos**: o front
aplica a máscara na tela e pode mandar com máscara (a API tira). Campos de texto vazios (`""`) viram `null`.

| Rota | Permissão |
|---|---|
| `GET /api/clientes`, `GET /api/clientes/:id`, `GET /api/clientes/:id/veiculos` | `clientes.ver` |
| `POST /api/clientes` | `clientes.criar` |
| `PATCH /api/clientes/:id`, `POST /api/clientes/:id/veiculos`, `PATCH /api/veiculos/:id`, `DELETE /api/veiculos/:id` | `clientes.editar` |
| `DELETE /api/clientes/:id` | `clientes.excluir` |
| `GET /api/lookup/cnpj/:cnpj` | `clientes.criar`/`clientes.editar` **ou** `fornecedores.criar`/`fornecedores.editar` |
| `GET /api/lookup/cep/:cep` | as mesmas do CNPJ **ou** `colaboradores.criar`/`colaboradores.editar` |
| `GET /api/lookup/clientes`, `GET /api/lookup/clientes/:id/veiculos` | `clientes.ver` **ou** `ordens_servico.ver` |
| `GET /api/lookup/clientes/:id/ordens-servico` | `ordens_servico.ver` **ou** `clientes.ver` |

### Cliente (resposta)

```json
{
  "id": "cm…", "nome": "Transportes Silva", "tipo": "JURIDICA",
  "razaoSocial": "Silva Transportes LTDA", "documento": "11222333000181",
  "inscricaoEstadual": null, "inscricaoMunicipal": null,
  "telefone": "12998765432", "email": "contato@silva.com.br",
  "cep": "12300000", "rua": "Rua das Flores", "numero": "10", "complemento": null,
  "bairro": "Centro", "cidade": "Jacareí", "uf": "SP", "codigoMunicipioIbge": "3524402",
  "regimeTributario": "SIMPLES", "simplesNacional": true, "retemIss": false, "consumidorFinal": false,
  "indicadorIe": 9,
  "createdAt": "2026-12-14T12:00:00.000Z", "updatedAt": "2026-12-14T12:00:00.000Z"
}
```

`GET /api/clientes/:id`, `POST` e `PATCH` devolvem o cliente + `"veiculos": Veiculo[]` (ordem modelo, placa).

### Campos de entrada (`POST /api/clientes`; no `PATCH` todos opcionais)

| Campo | Regra |
|---|---|
| `nome` | obrigatório, ≤150 |
| `tipo` | `FISICA` \| `JURIDICA` (padrão `JURIDICA`) |
| `razaoSocial` | ≤150; **obrigatória para `JURIDICA`**; para `FISICA` a API grava `null` (o que vier é ignorado) |
| `documento` | opcional; `JURIDICA` → CNPJ (14) com DV válido; `FISICA` → CPF (11) com DV válido |
| `inscricaoEstadual`, `inscricaoMunicipal` | ≤30 |
| `telefone` | 10 ou 11 dígitos (com DDD) |
| `email` | e-mail válido, gravado em minúsculas |
| `cep` | 8 dígitos · `rua` ≤150 · `numero` ≤20 · `complemento` ≤100 · `bairro` ≤100 · `cidade` ≤100 |
| `uf` | sigla (aceita minúscula) |
| `codigoMunicipioIbge` | 7 dígitos |
| `regimeTributario` | `SIMPLES` \| `PRESUMIDO` \| `REAL` \| `null` |
| `simplesNacional`, `retemIss`, `consumidorFinal` | boolean (padrão `false`) |
| `indicadorIe` | `1` contribuinte, `2` isento, `9` não contribuinte (padrão `9`) |

No **PATCH** as regras entre campos são conferidas com os valores já gravados: mudar só `tipo` para `FISICA` num cliente com CNPJ
dá 400 `details: [{ "path": "documento", "message": "CPF inválido" }]`; ao virar `FISICA` a razão social é apagada; voltar para
`JURIDICA` sem mandar `razaoSocial` dá 400 em `razaoSocial`.

### `GET /api/clientes`

Query: `page` (1), `pageSize` (**15**, máx. 100), `search`, `tipo` (`FISICA`|`JURIDICA`), `cidade` (contém, sem caixa).
`search` procura em nome e razão social (contém, sem caixa), documento (pelos dígitos digitados, com ou sem máscara, a partir de 3)
e placa dos veículos (com ou sem hífen, a partir de 3 caracteres). Ordem: nome (alfabética pt-BR, sem caixa).
Resposta: `{ data: (Cliente & { veiculosCount: number })[], meta }`.

### `DELETE /api/clientes/:id` → 204

Exclui o cliente **com os veículos e os documentos dele (arquivos apagados do storage)**. Cliente com OS → **409 `CLIENTE_HAS_OS`**.

### Veículos

`Veiculo = { id, clienteId, modelo, placa, createdAt }`.

- `GET /api/clientes/:id/veiculos` → `{ data: Veiculo[] }` (ordem modelo, placa). Cliente inexistente: 404.
- `POST /api/clientes/:id/veiculos` `{ modelo, placa }` → 201 `Veiculo`.
- `PATCH /api/veiculos/:id` `{ modelo?, placa? }` → 200 `Veiculo`. `DELETE /api/veiculos/:id` → 204; veículo usado em OS → **409 `VEICULO_HAS_OS`**.
- `modelo`: obrigatório, ≤60, gravado em **maiúsculas**. `placa`: aceita `abc-1234`, `ABC 1D23`; grava `ABC1234`/`ABC1D23`
  (antiga ou Mercosul). **Placa única no sistema**: repetida (em qualquer cliente) → **409 `PLACA_IN_USE`**
  `details: [{ "path": "placa", "message": "Placa já cadastrada" }]`.

### Consulta CNPJ / CEP (preencher o cadastro)

- `GET /api/lookup/cnpj/:cnpj` (CNPJ com ou sem máscara; DV inválido → 400): `{ cnpj, razaoSocial, nomeFantasia, telefone (dígitos),
  email, cep, rua, numero, complemento, bairro, cidade, uf, codigoMunicipioIbge, situacaoCadastral, existingClienteId, existingFornecedorId }`.
  `existingClienteId`/`existingFornecedorId` ≠ `null` = já existe cliente/fornecedor com esse CNPJ (o front pode oferecer abrir o cadastro).
  Fontes: BrasilAPI → minhareceita → CNPJá. 404 `CNPJ_NOT_FOUND`; fontes fora/timeout (5 s) → 502 `CNPJ_LOOKUP_FAILED`.
- `GET /api/lookup/cep/:cep`: `{ cep, rua, bairro, cidade, uf, codigoMunicipioIbge }` (IBGE só quando veio do ViaCEP; senão `null`).
  404 `CEP_NOT_FOUND`; falha → 502 `CEP_LOOKUP_FAILED`.
- Cache de 24 h em memória; **20 consultas/min por usuário** → 429 `RATE_LIMITED` com `Retry-After`.
  Em 502, o front deixa preencher à mão.

### Lookups enxutos (seleção na OS e no documento do cliente)

Para escolher cliente/veículo/OS **sem** abrir o cadastro completo (`GET /api/clientes` continua exigindo `clientes.ver`).
Query comum: `q` (opcional, até 100) e `limit` (1–50, padrão 20; >50 → 400). Schemas no shared (`lookup.ts`).

- `GET /api/lookup/clientes?q=` → `{ data: [{ id, nome, tipo, documento, placas: string[] }] }`, por nome (pt-BR).
  `q` busca em nome e razão social (contém, sem caixa, `%`/`_` literais), documento (só os dígitos, com 3+) e placa
  dos veículos (sem máscara, com 3+).
- `GET /api/lookup/clientes/:id/veiculos` → `{ data: [{ id, modelo, placa }] }` (todos, por modelo). 404 cliente inexistente.
- `GET /api/lookup/clientes/:id/ordens-servico?q=` → `{ data: [{ numero, codigo, tipo, data, placa, modelo }] }`, OS **e**
  orçamentos do cliente, `numero` desc, sem filtro de período. `q` só dígitos/hífen → número ou código **contém** (ver
  Ordens de serviço › Número e código) ou placa; senão placa (cadastrada ou digitada, sem máscara, 3+). `placa`/`modelo` vêm do veículo cadastrado ou do digitado
  (podem ser `null`). 404 cliente inexistente. Alimenta o campo OS dos documentos do cliente.

## Colaboradores

Sem exclusão: `PATCH { "ativo": false }` inativa. CPF, celular e CEP só com dígitos (aceita máscara na entrada).

| Rota | Permissão |
|---|---|
| `GET /api/colaboradores`, `GET /api/colaboradores/:id` | `colaboradores.ver` |
| `GET /api/colaboradores/ativos` | `colaboradores.ver` **ou** `ordens_servico.ver` |
| `POST /api/colaboradores` | `colaboradores.criar` (também libera `GET /api/lookup/cep/:cep`, ver Clientes) |
| `PATCH /api/colaboradores/:id` | `colaboradores.editar` |

`Colaborador = { id, nomeCompleto, cpf, rg, celular, email, cep, rua, numero, bairro, dataNascimento ("YYYY-MM-DD"|null), ativo, createdAt, updatedAt }`.

Entrada (`POST`; no `PATCH` tudo opcional): `nomeCompleto` obrigatório ≤150; `cpf` (DV válido); `rg` ≤20, gravado **normalizado** (sem ponto, traço e espaços; letras maiúsculas: `"12.345.678-x"` → `"12345678X"`; o front formata); `celular` 10/11 dígitos;
`email`; `cep` 8 dígitos; `rua` ≤150; `numero` ≤20; `bairro` ≤100; `dataNascimento` `YYYY-MM-DD`; `ativo` (padrão `true`).
Vazio (`""`) vira `null`.

`GET /api/colaboradores`: `page`, `pageSize` (**15**), `search` (nome; CPF/celular/RG pelos dígitos, a partir de 3), `ativo=true|false`.
Ordem: nome (pt-BR). Resposta `{ data: Colaborador[], meta }`.

`GET /api/colaboradores/ativos` → `{ data: [{ id, nomeCompleto }] }` (ativos, por nome; para a seleção de funcionários da OS).

## Documentos (colaboradores e clientes)

A mesma API nos dois escopos: troque `<escopo>` por `colaboradores` ou `clientes`. Os **tipos** de documento são cadastrados
pelo usuário, separados por escopo. Arquivos no storage (RustFS), baixados pela API (proxy).

| Rota | Permissão (`<modulo>` = `colaboradores` ou `clientes`) |
|---|---|
| `GET /api/<escopo>/doc-tipos`, `GET /api/<escopo>/:id/documentos`, `GET …/documentos/:docId/download` | `<modulo>.ver` |
| `POST /api/<escopo>/doc-tipos`, `PATCH /api/<escopo>/doc-tipos/:tipoId` | `<modulo>.editar` |
| `POST /api/<escopo>/:id/documentos` (upload), `PATCH /api/<escopo>/:id/documentos/:docId` | `<modulo>.editar` |
| `DELETE /api/<escopo>/doc-tipos/:tipoId`, `DELETE /api/<escopo>/:id/documentos/:docId` | `<modulo>.excluir` |

### Tipos

- `GET` → `{ data: [{ id, nome, documentosCount }] }` (ordem nome).
- `POST`/`PATCH` `{ nome }` (≤80) → `DocTipo`. Nome repetido no escopo (sem diferenciar caixa) → **409 `DOC_TIPO_EXISTS`**
  (`details: [{ path: "nome" }]`).
- `DELETE` → 204; tipo com documentos → **409 `DOC_TIPO_IN_USE`**. Tipo de outro escopo → 404.

### Documento

```json
{ "id": "cm…", "tipo": { "id": "cm…", "nome": "CNH" }, "data": "2026-12-14", "observacao": null,
  "fileName": "cnh.pdf", "mimeType": "application/pdf", "size": 123456,
  "createdAt": "…", "createdBy": { "id": "…", "name": "Fulano" } }
```

**Upload** `POST /api/<escopo>/:id/documentos`, `multipart/form-data`. Os **campos vêm antes dos arquivos**:
- `tipoId` (obrigatório, do mesmo escopo; senão 400 `details: [{ path: "tipoId", message: "Tipo de documento inválido" }]`);
- `data` `YYYY-MM-DD` (padrão **hoje em America/Sao_Paulo**);
- `observacao` ≤500;
- um ou mais arquivos (campo `files`, até **10 por envio**).

Cada arquivo vira **um documento** com os mesmos tipo/data/observação → 201 `{ data: Documento[] }`. Tipos aceitos: PDF, PNG, JPEG,
XLSX, XLSM, até **10 MB** cada (415 `FILE_TYPE_NOT_ALLOWED`, 413 `FILE_TOO_LARGE`; mais de 10 arquivos → 409 `ATTACHMENT_LIMIT`).
Tudo ou nada: se algo falhar, nada fica gravado nem no storage. Storage não configurado → 503 `STORAGE_UNAVAILABLE`.

**Lista** `GET /api/<escopo>/:id/documentos?page=&pageSize=&ano=&mes=&tipoId=`: `pageSize` padrão **10**; `mes` exige `ano`;
ordem data desc. Resposta `{ data: Documento[], meta, porTipo: [{ tipoId, nome, count }] }`. `porTipo` conta no período (ano/mês)
**sem** o filtro de tipo e sem paginação (para os chips de contagem por tipo).

`PATCH …/documentos/:docId` `{ tipoId?, data?, observacao? }` → `Documento`. `DELETE` → 204 (apaga o arquivo também).
`GET …/documentos/:docId/download?inline=true` → o arquivo (`inline` só para PDF/PNG/JPEG; senão `attachment`).
Documento de outro dono pela URL → 404.

**Vínculo com OS (só documentos de cliente):** campo `osNumero` no upload (multipart) e no `PATCH` (`null` desvincula); a OS
precisa ser **do mesmo cliente** (senão 400 `details: [{ "path": "osNumero", "message": "OS não encontrada para este cliente" }]`).
Filtro `?osNumero=N` na lista. Excluir a OS desvincula o documento (não apaga). `Documento.osNumero` vem `null` nos colaboradores. `Documento.osCodigo` = código `AAAA-NNNN` da OS vinculada (`null` sem OS).

## Fornecedores

Mesmos campos do postomolas. CNPJ, telefone e CEP só com dígitos (aceita máscara na entrada); vazio vira `null`.

| Rota | Permissão |
|---|---|
| `GET /api/fornecedores`, `GET /api/fornecedores/:id` | `fornecedores.ver` |
| `POST /api/fornecedores` | `fornecedores.criar` |
| `PATCH /api/fornecedores/:id` | `fornecedores.editar` |
| `DELETE /api/fornecedores/:id` → 204 | `fornecedores.excluir` |

`Fornecedor = { id, razaoSocial, nomeFantasia, cnpj, telefone, email, responsavel, cep, rua, numero, bairro, cidade, createdAt, updatedAt }`.

Entrada (`POST`; no `PATCH` tudo opcional): `razaoSocial` obrigatória ≤150; `nomeFantasia` ≤150; `cnpj` (14 dígitos, DV válido);
`telefone` 10/11 dígitos; `email`; `responsavel` ≤100; `cep` 8 dígitos; `rua` ≤150; `numero` ≤20; `bairro` ≤100; `cidade` ≤100.
**CNPJ único** entre fornecedores: repetido → **409 `CNPJ_IN_USE`** `details: [{ "path": "cnpj" }]`.

`GET /api/fornecedores`: `page`, `pageSize` (**15**), `search` (razão social, nome fantasia; CNPJ pelos dígitos, a partir de 3),
`cidade` (contém, sem caixa). Ordem: razão social (pt-BR). Resposta `{ data: Fornecedor[], meta }`.
Preencher pelo CNPJ: `GET /api/lookup/cnpj/:cnpj` (seção Clientes), que traz `existingFornecedorId`.

## Ordens de serviço

OS e orçamentos (mesma tabela, `tipo` `SERVICO` | `ORCAMENTO`). Valores em **número** (R$ com 2 casas; quantidade com 3);
datas `YYYY-MM-DD`; "hoje" = America/Sao_Paulo. **Toda escrita em `/api/ordens-servico/:numero/*` devolve a `OsDetail` inteira**
(201 ao criar, 200 nas demais, inclusive `DELETE` de item/pagamento/pendência). Exceção: `DELETE /:numero` → 204.

**Número e código:** `numero` é a sequência global do banco (OS e orçamentos compartilham; não reinicia por ano) e continua
sendo a chave das rotas. Para exibir/buscar, `codigo` = **`AAAA-NNNN`**: ano da `data` da OS + `numero` com 4 dígitos à
esquerda (ex. `2026-0005`; acima de 9999 não trunca: `2026-12345`). Helper no shared: `osCodigo(numero, data)`. Busca por
número/código ('contém'): só dígitos casa o número puro ou com 4 dígitos (`5`, `0005`); com hífen casa o código (`2026-00`).

| Rota | Permissão |
|---|---|
| `GET /api/ordens-servico`, `GET /:numero`, `GET /graficos/mensal` | `ordens_servico.ver` |
| `POST /api/ordens-servico`, `PATCH /:numero`, `DELETE /:numero`, `POST /:numero/converter`, `PUT\|DELETE /:numero/desconto`, itens, pagamentos, pendências | `ordens_servico.ver` |
| `GET /api/colaboradores/ativos` (funcionários para a OS) | `colaboradores.ver` ou `ordens_servico.ver` |

Como no postomolas, **quem acessa a OS (`ordens_servico.ver`) faz tudo nela**: criar, editar, itens, desconto, pagamentos,
pendências, converter orçamento, imprimir **e excluir**. O módulo só tem essa chave. `ordens_servico.criar`/`editar` saíram
na migração `20261215010000_os_permissao_unica` (quem tinha uma delas ganhou `ver`); `ordens_servico.excluir` saiu na
`20261215020000_os_excluir_com_ver` (apaga a chave e os vínculos; quem tem `ver` passa a excluir).

### Cabeçalho

`POST /api/ordens-servico`:
```json
{ "tipo": "SERVICO", "data": "2026-12-14", "clienteId": "cm…",
  "veiculoId": "cm…", "modelo": null, "placa": null,
  "funcionarioIds": ["cm…"], "nf": null, "nfs": null, "vencimento": null }
```
- `tipo` padrão `SERVICO`; `data` padrão hoje. `clienteId` obrigatório (inexistente → 400 `clienteId`).
- Veículo: **`veiculoId` (do mesmo cliente; senão 400 `veiculoId`) OU `modelo`/`placa` digitados** (placa normalizada como no
  cadastro; modelo em maiúsculas). Com `veiculoId`, os digitados são gravados `null`.
- `funcionarioIds`: colaboradores (inexistente → 400 `funcionarioIds`).
- `numero` é sequencial (gerado pelo banco).

`PATCH /:numero`: os mesmos campos, opcionais (menos `tipo`). Trocar o cliente exige veículo compatível e desvincula documentos do
cliente antigo. `funcionarioIds` substitui a lista.
`POST /:numero/converter`: orçamento → serviço (número, itens e pagamentos ficam); já é serviço → **409 `OS_JA_SERVICO`**.
Impressão do orçamento: constante `OBS_ORCAMENTO` do shared.

### Desconto

`PUT /:numero/desconto` `{ "tipo": "PERCENTUAL" | "VALOR", "valor": 10 }`: `valor` é o percentual (≤100) ou o R$. A API grava
**sempre o R$ final**, calculado sobre o total atual (`descontoTipo` guarda só como foi digitado). Maior que o total → 400
**`DESCONTO_MAIOR_QUE_TOTAL`**. Mudar itens **não recalcula** o desconto, mas ele nunca fica maior que o total geral (é reduzido ao
total se os itens caírem). `DELETE /:numero/desconto` remove.

### Itens

- `POST /:numero/servicos` `{ quantidade, descricao, valorUnitario, solda }`; `PATCH /:numero/servicos/:id` (parcial); `DELETE`.
- `POST /:numero/materiais` `{ quantidade, descricao, valorUnitario }`; `PATCH|DELETE /:numero/materiais/:id`.
- `quantidade` > 0 com até 3 casas; `valorUnitario` > 0 com até 2; `descricao` ≤500. `valorTotal` = quantidade × unitário
  (arredondado em centavos). Os totais da OS são recalculados a cada mudança.

### Pagamentos

`POST /:numero/pagamentos`:

| `tipo` | corpo | linhas geradas |
|---|---|---|
| `PIX` (à vista) | `{ tipo, valor }` | 1, `aVista: true`, **PAGO** (`pagoEm` hoje) |
| `DINHEIRO` | `{ tipo, valor }` | idem |
| `PIX` parcelado | `{ tipo, valor, parcelado: true, parcelas, vencimentos? }` | `parcelas` linhas PENDENTES |
| `BOLETO` | `{ tipo, valor, parcelas?, vencimentos? }` | `parcelas` (padrão 1) linhas PENDENTES |
| `DEBITO` | `{ tipo, valor, taxaPercentual }` | 1 PENDENTE, `valorLiquido = V − V·T/100` |
| `CREDITO` | `{ tipo, valor, taxaPercentual, parcelasCredito? }` | **1** PENDENTE com `parcelaTotal = parcelasCredito` |

Parcelas: as N−1 primeiras = floor(V/N) em centavos, a última absorve a sobra (100 em 3 → 33,33 / 33,33 / 33,34; helper
`parcelasValores` no shared). `vencimentos`: um por parcela (`YYYY-MM-DD` ou `null`). `taxaPercentual` obrigatória em débito/crédito.

`PATCH /:numero/pagamentos/:id` `{ "status": "PAGO" | "PENDENTE" }` (PAGO grava `pagoEm` = hoje). `DELETE /:numero/pagamentos/:id`.

`Pagamento = { id, tipo, aVista, parcelaNumero, parcelaTotal, vencimento, taxaPercentual, valor, valorLiquido, status, pagoEm, createdAt }`.
`status`: `PENDENTE` | `PAGO` | **`VENCIDO`** (calculado: pendente com vencimento antes de hoje). `totalPago`: ver Lista (todos os pagamentos, qualquer status).

### Pendências

`POST /:numero/pendencias` `{ descricao, dataRetorno }`; `PATCH /:numero/pendencias/:id` `{ descricao?, dataRetorno?, status? }`
(`PENDENTE` | `REALIZADO`); `DELETE`.

### Lista: `GET /api/ordens-servico`

Query: `tipo` (`SERVICO` padrão | `ORCAMENTO`), `data` (exata; tem prioridade) **ou** `ano` + `mes` (mês exige ano), `placa`
(contém, com ou sem hífen; veículo cadastrado ou digitado), `clienteId`, `cliente` (nome contém), `page`, `pageSize` (**15**).
Ordem: número desc. Resposta:
```json
{ "data": [OsListItem], "meta": { … },
  "resumo": { "quantidade": 2, "totalServicos": 100, "totalMateriais": 50, "totalGeral": 150, "desconto": 10, "totalComDesconto": 140, "totalPago": 40 } }
```
`resumo` soma **todas** as OS do filtro (não só a página).

`OsListItem = { numero, codigo, tipo, data, cliente: { id, nome, documento }, funcionarios: [{ id, nomeCompleto }], placa, modelo, nf, nfs,
vencimento, totalServicos, totalMateriais, totalGeral, desconto, totalComDesconto, tiposPagamento: TipoPagamento[], totalPago }`.

**`totalPago`** (lista, resumo e detalhe) = Σ `valorLiquido` (= `valor` sem taxa) de **todos** os pagamentos da OS, **qualquer
status** (igual ao postomolas). Helper no shared: `somaPagamentos`.

`OsDetail = OsListItem & { veiculoId, descontoTipo, totalSolda, servicos: [{ id, quantidade, descricao, valorUnitario,
valorTotal, solda }], materiais: [{ id, quantidade, descricao, valorUnitario, valorTotal }], pagamentos: Pagamento[],
pendencias: [{ id, descricao, dataRetorno, status, createdAt }], createdAt, updatedAt }`.

### Gráfico: `GET /api/ordens-servico/graficos/mensal?ano=2026`

Só OS de **serviço**, pela data da OS. Sempre 12 itens:
`{ data: [{ mes, totalOs, totalServicos, totalMateriais, totalGeral, desconto, totalComDesconto, totalSolda }] }`
(`totalSolda` = Σ itens de serviço com solda).

## Cobranças

Uma linha por **parcela de boleto ou pix parcelado** de **OS de serviço** (pix à vista e dinheiro já entram pagos e ficam fora;
orçamentos ficam fora). Permissões: `cobrancas.ver` (GET), `cobrancas.editar` (marcar pago/pendente).

`GET /api/cobrancas?tipo=BOLETO|PIX` (**obrigatório**) `&os=&nf=&nfs=&placa=&cliente=&status=PENDENTE|PAGO|VENCIDO&ano=&mes=&page=&pageSize=`
- `os` contém, por número ou código (só dígitos e hífen; `os=2` acha 2, 12, 120…; `os=2026-0005`; ver Ordens de serviço ›
  Número e código); `nf`, `nfs`, `placa`, `cliente` (nome) contêm, sem caixa; `ano`/`mes` sobre o **vencimento** (sem vencimento, a
  data da OS); `pageSize` padrão **20**. Ordem: vencimento (sem vencimento por último), OS desc, parcela.
- Resposta `{ data: Cobranca[], meta, resumo: { pendente, vencido, pago } }` (somas em R$ do filtro, ignorando `status`).

`Cobranca = { pagamentoId, osNumero, osCodigo, nf, nfs, placa, modelo, cliente: { id, nome }, dataOs, tipo, parcelaNumero, parcelaTotal,
vencimento, valor, status, pagoEm }`.

`PATCH /api/cobrancas/:pagamentoId` `{ "status": "PAGO" | "PENDENTE" }` → `Cobranca` (pagamento que não é cobrança → 404).

`GET /api/cobrancas/grafico?ano=2026&tipo=BOLETO` → 12 meses `{ data: [{ mes, pendente, vencido, pago }] }`, por mês de
vencimento (parcelas sem vencimento ficam fora).

## Padrão de anexos (todos os módulos)

Infra genérica: `apps/api/src/lib/uploads.ts` (`receiveUploads`, `requireStorage`, `contentDisposition`, `inlineAllowed`,
`removeObjects`). Cada módulo com anexos expõe as 4 rotas abaixo sob o próprio recurso (`:recurso` = ex. `colaboradores/:id`)
e documenta aqui o recurso e a permissão.

| Método e rota | Sucesso |
|---|---|
| `GET /api/:recurso/attachments` | 200 `{ "data": [Attachment] }` (mais antigo primeiro) |
| `POST /api/:recurso/attachments` | 201 `{ "data": [Attachment] }` (os criados) |
| `GET /api/:recurso/attachments/:attId` | 200 arquivo (stream) com `Content-Type` e `Content-Disposition` |
| `DELETE /api/:recurso/attachments/:attId` | 204 |

`Attachment`: `{ "id", "fileName": "nota fiscal.pdf", "mimeType": "application/pdf", "size": 12345, "createdAt": "ISO", "createdBy": { "id", "name" } | null }`.

**Upload:** `multipart/form-data`, **um ou mais arquivos** no mesmo request, campo **`files`** (qualquer nome de campo de arquivo é aceito).
Não envie `Content-Type` manualmente no fetch (deixe o navegador pôr o boundary). Sem nenhum arquivo: 400.
- Tipos: **PDF, PNG, JPEG (.jpg/.jpeg), XLSX, XLSM**. Confere extensão **e** conteúdo (assinatura do arquivo). `mimeType` é definido pela API.
- **10 MB por arquivo**, **5 anexos por registro** (padrão `ATTACHMENT_MAX_PER_ITEM`; o módulo pode definir outro) (somando os que já existem).
- Tudo ou nada: se um arquivo do lote falha, nenhum é salvo.
- Erros: **415 `FILE_TYPE_NOT_ALLOWED`** (details: `{ fileName }`), **413 `FILE_TOO_LARGE`** (details: `{ fileName, maxBytes }`),
  **409 `ATTACHMENT_LIMIT`** (details: `{ max: 5, current }`), 400 `VALIDATION_ERROR` (sem arquivo), 404 (registro/anexo),
  **503 `STORAGE_UNAVAILABLE`** (storage não configurado no servidor: vale para as 4 rotas).

**Download:** `GET .../attachments/:attId` devolve o arquivo pela API (mesma origem, cookie de sessão). Padrão `Content-Disposition: attachment`.
`?inline=true` = `inline` para abrir no navegador (só PDF/PNG/JPEG; XLSX/XLSM sempre attachment). Use como `href` / `window.open`.

Excluir o registro apaga os anexos (banco + storage).

---

## Para o backend: proteger rotas novas

**Default-deny.** **Toda** rota precisa declarar `config.access`, senão a API **não sobe** (hook `onRoute`). Um hook global `onRequest` (`src/plugins/access-control.ts`) aplica a regra a **toda** requisição. A decisão usa **só o config da rota resolvida pelo Fastify** (`request.routeOptions.config.access`), nunca a string da URL: caminho codificado (`/%61pi`), URL absoluta, maiúsculas, barras duplas etc. não contornam o guard. Rota inexistente também passa pelo guard: 401 sem sessão, 404 com sessão.

```ts
import { access } from "../plugins/access-control";
import { PERMISSIONS } from "@molas/shared";

app.get("/api/x", { config: { access: access.any(PERMISSIONS.CLIENTES_VER) } }, handler);      // sessão + uma das permissões
app.get("/api/y", { config: { access: access.admin(PERMISSIONS.USUARIOS_VER) } }, handler);    // sessão + grupo Administrador + permissão
// access.authenticated (só sessão) e access.public: reservados às exceções abaixo; o teste falha se usados em outra rota
```

- Público: **só** `POST /api/auth/sign-in/email`.
- Só sessão: `GET /api/me`, `GET /api/auth/get-session`, `POST /api/auth/sign-out`.
- `test/access-control.test.ts` enumera todas as rotas registradas e falha se alguma fugir dessas regras ou responder sem 401 quando chamada sem cookie.

Dentro do handler: `request.authContext.user` e `await loadAccess(request)` (grupo e permissões, com cache por requisição).
Nova permissão: adicione em `PERMISSIONS` e `PERMISSION_CATALOG` (`packages/shared/src/permissions.ts`). O ADMIN recebe todas automaticamente.

### Ordenação de texto e busca

- Colunas ordenadas por nome usam collation `"pt-BR-x-icu"` (migration `20261214020000_collation_ptbr`): o postgres alpine ordena
  `en_US.utf8` como `C` (maiúsculas antes). O Prisma não modela collation: em tabela nova, acrescente o `ALTER COLUMN … COLLATE`
  à mão na migration.
- `contains` do Prisma **não escapa** `%`/`_`: use `escapeLike()` (`src/lib/like.ts`) no termo de busca.

### Desempenho (orçamento de queries)

- Toda requisição autenticada = `getSession` do Better Auth (2 queries: sessão + usuário) + `getUserAccess` (**1 query**: usuário + grupo + permissões). Sem cache de permissões: revogar grupo/permissão ou desativar usuário vale na próxima requisição.
- Listagens: `count` e página em paralelo (`Promise.all`), sem `$transaction` explícita.
- `test/query-budget.test.ts` trava esses números; se uma mudança precisar de mais queries, ajuste o teste conscientemente.
- Banco: a app SEMPRE via pgbouncer (`DATABASE_URL ?pgbouncer=true`, validado no boot), dev e produção. Nesse modo o Prisma envolve cada query em `BEGIN; DEALLOCATE ALL; …; COMMIT` (o teste de orçamento desconta esse envelope). Migrations/seed: `DIRECT_URL` direto no postgres. Nunca `localhost` nas URLs do banco no Windows (cada conexão nova espera ~2 s tentando IPv6). `API_HOST=localhost` escuta em 127.0.0.1 e ::1.

## Produção (observação)

Se front e API ficarem em **sites diferentes** (domínios distintos, não só portas), o cookie `SameSite=Lax` não é enviado. Nesse caso sirva os dois no mesmo domínio (ex.: `app.x.com` e `api.x.com`, ou com proxy em `/api`). Hoje, em dev, `localhost:5173` e `localhost:3333` contam como o mesmo site.
