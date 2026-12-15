# Deploy (VPS própria / Dokploy)

Um domínio só (ex.: `https://molas.exemplo.com.br`, defina o real). O proxy (Traefik do Dokploy) manda `PathPrefix(/api)`
para o container da API (sem strip: a API já atende `/api/...`) e o resto para o container web.
Banco: Postgres 16 **sempre atrás do PgBouncer** (transaction mode), igual ao dev.

## Compose de produção (`docker-compose.prod.yml`)

Sobe `postgres` (sem porta pública) + `pgbouncer` + `api` + `web` numa rede interna. Portas publicadas = as padrão do jb
(API 3333, web 8080→80), parametrizadas por env (`API_PORT`, `API_PUBLISH`, `WEB_PORT`, `WEB_PUBLISH`); por padrão
só em 127.0.0.1 (o proxy acessa pela rede interna). RustFS/S3 é externo (`S3_*`).

```bash
# .env.prod na VPS (nunca no repositório): POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, BETTER_AUTH_SECRET,
# BETTER_AUTH_URL, WEB_URL, ADMIN_* (só 1º deploy), S3_* ...
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml logs -f api   # "All migrations have been successfully applied" / "Bootstrap: ..."
```

### PgBouncer (obrigatório)

| Conexão | Para quê | URL |
| --- | --- | --- |
| `DATABASE_URL` | a API (todas as queries) | `postgresql://U:S@pgbouncer:5432/molas_lider?pgbouncer=true&connection_limit=10&pool_timeout=20` |
| `DIRECT_URL` | `prisma migrate deploy` e bootstrap | `postgresql://U:S@postgres:5432/molas_lider` (sem `pgbouncer=true`) |

- A API **não sobe** se `DATABASE_URL` não tiver `?pgbouncer=true`, se `DIRECT_URL` tiver, ou se forem iguais (validação no boot).
- O entrypoint **falha** sem `DIRECT_URL` (migrations precisam de sessão/advisory lock, que o transaction mode não garante).
- `pgbouncer=true`: o Prisma não usa prepared statements nomeados e envolve cada query em `BEGIN; DEALLOCATE ALL; …; COMMIT`
  (idas e voltas extras, desprezíveis na rede interna).
- Pool: `connection_limit` (Prisma → pgbouncer, por processo) 10; pgbouncer → postgres `DEFAULT_POOL_SIZE` 20 por banco/usuário,
  `MAX_DB_CONNECTIONS` 40, `MAX_CLIENT_CONN` 200, `QUERY_WAIT_TIMEOUT` 30 s (Postgres padrão: `max_connections` 100).
  Ajustáveis por env (`DB_CONNECTION_LIMIT`, `PGBOUNCER_DEFAULT_POOL_SIZE`, `PGBOUNCER_MAX_DB_CONNECTIONS`, `PGBOUNCER_MAX_CLIENT_CONN`).
- Usando o serviço de Postgres do Dokploy em vez do compose: suba o `pgbouncer` (mesma imagem/env) apontando
  `DB_HOST` para o host interno do banco e use as duas URLs acima.

## API (apps/api)

**Arquivos:** `apps/api/Dockerfile` (multi-stage, contexto = raiz, node:22-slim + pnpm via corepack: install completo →
tsup → install só de produção → imagem final sem fontes/devDeps, usuário `node` não-root, `EXPOSE 3333`),
`apps/api/docker/entrypoint.sh`, `.dockerignore` (raiz).

**O que o container faz ao subir** (`entrypoint.sh`, falha em qualquer passo = container não sobe):

1. `prisma migrate deploy` (só migrations novas; nunca reseta). Usa `DIRECT_URL` (obrigatória; sem ela o container não sobe).
2. `node dist/bootstrap.js` (seed de produção, idempotente, roda a **todo start**):
   - sempre: sincroniza o catálogo de permissões no grupo **Administrador**;
   - **só se não existir nenhum usuário no grupo Administrador** (instalação nova): cria o admin
     com `ADMIN_NAME`/`ADMIN_EMAIL`/`ADMIN_PASSWORD`;
   - nunca altera senha/e-mail de admin existente (trocar o e-mail pela tela não gera outro admin), nunca promove
     usuário comum (se não há admin mas o `ADMIN_EMAIL` já é de um usuário, falha com mensagem clara).
   - Depois do primeiro deploy, `ADMIN_PASSWORD` (e `ADMIN_EMAIL`) **podem e devem ser removidos** do env.
   - Rodar à mão (ex.: terminal do container no Dokploy): `node /app/apps/api/dist/bootstrap.js`.
3. `node dist/server.js` (escuta em `0.0.0.0:3333`).

**Healthcheck:** `GET /api/health` exige sessão de admin (regra: só o login é público), então o `HEALTHCHECK` do
Docker aceita **200 ou 401** (processo e roteamento de pé). Para checar o banco, use `/api/health` logado como admin.

**Build/teste local:**

```bash
docker build -f apps/api/Dockerfile -t molas-api .            # contexto = raiz do monorepo
docker run --rm -p 3399:3333 --env-file api.env molas-api     # api.env com as variáveis abaixo
curl -i http://127.0.0.1:3399/api/health                    # 401 = de pé
```

**Variáveis de produção** (Environment da aplicação "api" no Dokploy; nada disso vai no repositório):

| Variável | Exemplo | Obrigatória? | Observação |
| --- | --- | --- | --- |
| `DATABASE_URL` | `postgresql://molas:SENHA@pgbouncer:5432/molas_lider?pgbouncer=true&connection_limit=10&pool_timeout=20` | sim | Via pgbouncer (obrigatório `?pgbouncer=true`). |
| `DIRECT_URL` | `postgresql://molas:SENHA@postgres:5432/molas_lider` | sim | Direto no postgres: migrations/bootstrap. |
| `BETTER_AUTH_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` | sim | ≥ 32 caracteres. Trocar invalida todas as sessões. |
| `BETTER_AUTH_URL` | `https://molas.exemplo.com.br` | sim | URL pública (https). A API usa `basePath /api/auth`. |
| `WEB_URL` | `https://molas.exemplo.com.br` | sim | Origem do front: CORS + `trustedOrigins` do login (mesma origem). |
| `TRUST_PROXY` | `1` | sim (atrás do Traefik) | 1 hop confiável para `X-Forwarded-For` (rate limit por IP real). |
| `NODE_ENV` | `production` | já vem na imagem | Em `production`: cookies `__Secure-…; Secure; HttpOnly; SameSite=Lax`. |
| `API_HOST` | `0.0.0.0` | já vem na imagem | |
| `API_PORT` | `3333` | já vem na imagem | Container port do domínio no Dokploy. |
| `LOG_LEVEL` | `info` | não | `fatal`…`trace`, `silent`. |
| `ADMIN_EMAIL` | `admin@molas.exemplo.com.br` | só no 1º deploy | Admin inicial (só se não houver admin). |
| `ADMIN_PASSWORD` | (senha forte, 8–128) | só no 1º deploy | Remova depois do primeiro start. |
| `ADMIN_NAME` | `Administrador` | não | Padrão `Administrador`. |
| `LOGIN_IP_MAX_ATTEMPTS` | `20` | não | Tentativas por IP na janela. |
| `LOGIN_IP_WINDOW_MINUTES` | `15` | não | |
| `LOGIN_ACCOUNT_MAX_FAILURES` | `5` | não | Falhas seguidas no mesmo e-mail até bloquear. |
| `LOGIN_LOCK_BASE_MINUTES` | `15` | não | Bloqueio progressivo (dobra a cada repetição). |
| `LOGIN_LOCK_MAX_MINUTES` | `1440` | não | Teto do bloqueio. |
| `S3_ENDPOINT` | `https://s3.exemplo.com.br` | sim p/ anexos | Sem as `S3_*` a API sobe, mas as rotas de anexo respondem 503. |
| `S3_REGION` | `us-east-1` | não | Padrão `us-east-1`. |
| `S3_BUCKET` | `molas-lider` | sim p/ anexos | Bucket privado (já criado no RustFS de produção). |
| `S3_ACCESS_KEY` | (do RustFS do Dokploy) | sim p/ anexos | Segredo: só no Environment do Dokploy. |
| `S3_SECRET_KEY` | (do RustFS do Dokploy) | sim p/ anexos | Segredo: só no Environment do Dokploy. |
| `S3_FORCE_PATH_STYLE` | `true` | não | Padrão `true` (RustFS). |

**Dokploy (aplicação "api"):**

1. Banco: criar serviço **Postgres** no Dokploy (sem porta externa); usar a *Internal Connection URL* em `DATABASE_URL`.
2. Create Application → GitHub `OmannaGod/molas_lider`, branch `main`.
3. Build Type **Dockerfile**: Docker File `apps/api/Dockerfile`, Docker Context Path `.` (raiz).
4. Environment: tabela acima.
5. Domains: host `molas.exemplo.com.br`, path `/api`, **sem strip path**, container port **3333**, HTTPS ligado.
6. Deploy. Conferir no log: `All migrations have been successfully applied` / `No pending migrations` e
   `Bootstrap: ...`; depois login em `https://molas.exemplo.com.br`. Em seguida remover `ADMIN_PASSWORD` do env.

**Servidor:** 1 vCPU / 3.8 GB + swap 2 GB (`/swapfile`, `vm.swappiness=10`). O build usa cache do store do pnpm (BuildKit).

## Web (apps/web)

SPA estática (Vite) servida por **nginx:alpine** na porta **80**. O front chama a API na **mesma origem**
(`/api/...` relativo), então não há CORS nem cookie cross-site em produção.

**Arquivos:** `apps/web/Dockerfile` (multi-stage: node 22 + pnpm via corepack → nginx) e `apps/web/nginx.conf`.

**Build local:**

```bash
docker build -f apps/web/Dockerfile -t molas-web .   # contexto = raiz do monorepo
docker run --rm -p 8080:80 molas-web                 # http://localhost:8080/usuarios → index.html
```

**Build args:**

| Arg | Padrão | Uso |
| --- | --- | --- |
| `VITE_API_URL` | vazio | Vazio = mesma origem (o Traefik manda `/api` para a API). Só preencha se a API ficar em outro domínio (aí a API precisa liberar CORS/cookies para o domínio do web). |

`VITE_*` entra no bundle na hora do build: mudou, precisa rebuild. Não vai segredo nenhum no web.

**nginx:** fallback SPA (`try_files $uri $uri/ /index.html`), `/assets/*` com `Cache-Control: public, max-age=31536000, immutable`
(nomes com hash), `index.html` com `no-cache`, gzip, `server_tokens off`, `nosniff`/`X-Frame-Options: DENY`/`Referrer-Policy`.
`/api/*` que chegar no nginx responde **404** (sinal de roteamento errado no Traefik; o nginx não faz proxy da API).
Healthcheck em `GET /healthz` (200 `ok`).

**Dokploy (aplicação "web"):**

1. Create Application → Provider GitHub, repo `OmannaGod/molas_lider`, branch `main`.
2. Build Type **Dockerfile**: Docker File `apps/web/Dockerfile`, Docker Context Path `.` (raiz).
3. Build args: nenhum (ou `VITE_API_URL=` vazio). Environment: nenhuma.
4. Domains: host `molas.exemplo.com.br`, path `/`, container port **80**, HTTPS ligado (Let's Encrypt).
   A API usa o mesmo host com path `/api` (seção API); o Traefik prioriza o path mais longo, então `/api` vai para a API.
5. Deploy. Conferir: `https://molas.exemplo.com.br/usuarios` abre o app (não 404) e o login funciona.
6. Opcional: Auto Deploy (webhook do GitHub) no push para `main`.


## Storage (RustFS / S3)

A API usa o storage para os **anexos** (infra genérica `apps/api/src/lib/uploads.ts`: chave `{modulo}/{id}/{anexoId}-{nome}`;
upload e download passam pela API, o bucket fica privado). Variáveis: `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE`
(tabela da seção API). Sem elas as rotas de anexo respondem 503 e o resto funciona. Testes usam o bucket `molas-lider-test`.

**Dev (local, docker-compose):** serviço `rustfs` (`rustfs/rustfs:1.0.7`, volume `molas_rustfs_data`) + `rustfs-init`
(one-shot que cria o bucket `molas-lider` se não existir).

```bash
docker compose up -d rustfs rustfs-init   # precisa de RUSTFS_ACCESS_KEY/RUSTFS_SECRET_KEY no .env
```

- S3: `http://127.0.0.1:9000` (path-style, região `us-east-1`); console: `http://127.0.0.1:9001/rustfs/console/`
  (login com as credenciais do `.env`). Portas só em 127.0.0.1.
- Credenciais de dev são geradas localmente e ficam só no `.env`. **A API de dev nunca aponta para o storage de produção.**

**Produção (Dokploy):** RustFS próprio do Dokploy.

- Endpoint S3: `https://s3.exemplo.com.br` · console: `https://storage.exemplo.com.br`.
- Credenciais **só no Environment do Dokploy** (nunca no repositório nem no `.env` de dev).
- Produção da API: `S3_ENDPOINT=https://s3.exemplo.com.br`, `S3_BUCKET=molas-lider`, `S3_FORCE_PATH_STYLE=true`,
  `S3_REGION=us-east-1` + chaves do RustFS. A API fala com o S3 pelo domínio público (passa pelo Cloudflare).
- Anexos: até 10 MB por arquivo e 5 por registro (padrão) (bem abaixo do limite do Cloudflare).
- O Cloudflare limita o corpo a **100 MB por requisição**: uploads maiores precisam de multipart upload
  com partes < 100 MB (vale também para URLs pré-assinadas, que passam pelo mesmo proxy).
