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
| `ordens_servico` | Ordens de serviço e orçamentos | (etapa 2) |
| `cobrancas` | Cobranças | (etapa 2) |
| `clientes` | Clientes e veículos | (etapa 2) |
| `colaboradores` | Colaboradores e arquivos | (etapa 2) |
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
      { "key": "ordens_servico.ver", "label": "Ver ordens de serviço e orçamentos" },
      { "key": "ordens_servico.criar", "label": "Criar ordens de serviço e orçamentos" },
      { "key": "ordens_servico.editar", "label": "Editar ordens de serviço e orçamentos" },
      { "key": "ordens_servico.excluir", "label": "Excluir ordens de serviço e orçamentos" }
    ] },
    "... cobrancas, clientes, colaboradores, usuarios, grupos (mesma forma)"
  ]
}
```

O catálogo vem do código (`PERMISSION_CATALOG` em `@molas/shared`), não é editável pela tela.

### Erros comuns de usuários e grupos

400 `VALIDATION_ERROR` (com `details`) · 401 `UNAUTHORIZED` · 403 `FORBIDDEN` · 404 `NOT_FOUND` · 409 (tabelas acima).

---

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

### Desempenho (orçamento de queries)

- Toda requisição autenticada = `getSession` do Better Auth (2 queries: sessão + usuário) + `getUserAccess` (**1 query**: usuário + grupo + permissões). Sem cache de permissões: revogar grupo/permissão ou desativar usuário vale na próxima requisição.
- Listagens: `count` e página em paralelo (`Promise.all`), sem `$transaction` explícita.
- `test/query-budget.test.ts` trava esses números; se uma mudança precisar de mais queries, ajuste o teste conscientemente.
- Banco: a app SEMPRE via pgbouncer (`DATABASE_URL ?pgbouncer=true`, validado no boot), dev e produção. Nesse modo o Prisma envolve cada query em `BEGIN; DEALLOCATE ALL; …; COMMIT` (o teste de orçamento desconta esse envelope). Migrations/seed: `DIRECT_URL` direto no postgres. Nunca `localhost` nas URLs do banco no Windows (cada conexão nova espera ~2 s tentando IPv6). `API_HOST=localhost` escuta em 127.0.0.1 e ::1.

## Produção (observação)

Se front e API ficarem em **sites diferentes** (domínios distintos, não só portas), o cookie `SameSite=Lax` não é enviado. Nesse caso sirva os dois no mesmo domínio (ex.: `app.x.com` e `api.x.com`, ou com proxy em `/api`). Hoje, em dev, `localhost:5173` e `localhost:3333` contam como o mesmo site.
