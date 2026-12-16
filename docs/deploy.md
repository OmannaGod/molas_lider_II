# Deploy (Dokploy)

Um domínio só: **`https://lider.postomolas.com.br`**. O Traefik do Dokploy manda
`PathPrefix(/api)` para o container da API (sem strip: a API já atende `/api/...`) e o resto para o container web.

Igual ao jb_peixaria: **Postgres** e **RustFS** são serviços do Dokploy (só apontados no Environment); **api** e **web** são
*Applications* do Dokploy buildadas pelos Dockerfiles do repositório `OmannaGod/molas_lider_II` (branch `main`).

**Diferença obrigatória do molas:** a API fala com o banco **sempre pelo PgBouncer** (transaction mode). Migrations e
bootstrap vão direto no Postgres. Sem isso a API não sobe (validação do env no boot).

```
Navegador ──https──> Traefik ──/api──> api (3333) ──DATABASE_URL──> pgbouncer (5432) ──> postgres (5432)
                             └──/────> web (80)        └─DIRECT_URL (migrations/bootstrap)──────┘
                                       api ──S3_ENDPOINT──> RustFS (bucket molas-lider)
```

## Produção atual

Servidor `189.11.186.127` (1 vCPU / 3.8 GB), Dokploy v0.31.12, projeto **`molas-lider-ii`** (ambiente `production`).
DNS na **Locaweb** (registros A, TTL 3600; sem Cloudflare): `lider`, `s3lider`, `storagelider`, `painellider` → `189.11.186.127`.
Certificados: Let's Encrypt (pelo Traefik do Dokploy). Código: `git@github.com:OmannaGod/molas_lider_II.git`, branch `main`,
via SSH Key do Dokploy `github-molas-lider-ii` (cadastrada no GitHub como *deploy key* só leitura).

| Serviço (Dokploy) | Tipo | Host interno (rede `dokploy-network`) | Porta | Domínio público |
| --- | --- | --- | --- | --- |
| `molas-db` | Database PostgreSQL, imagem `postgres:17` | `molasliderii-molasdb-spgc3v` | 5432 | — (sem porta externa) |
| `molas-pgbouncer` | Application, Docker image `edoburu/pgbouncer:v1.24.1-p1` | `molasliderii-molaspgbouncer-ubfmxb` | 5432 | — |
| `molas-rustfs` | Compose (raw), `rustfs/rustfs:1.0.7` | `molasliderii-molasrustfs-lrfwpa` (serviço `rustfs`) | 9000 / 9001 | `s3lider.postomolas.com.br` (S3) · `storagelider.postomolas.com.br` (console) |
| `molas-api` | Application, Dockerfile `apps/api/Dockerfile` | `molasliderii-molasapi-uvhv5b` | 3333 | `lider.postomolas.com.br` path `/api` |
| `molas-web` | Application, Dockerfile `apps/web/Dockerfile` | `molasliderii-molasweb-vsbglq` | 80 | `lider.postomolas.com.br` path `/` |

Senhas e chaves: **só** no Environment de cada serviço no Dokploy (nunca no repositório). Os sufixos (`-spgc3v` etc.)
são gerados pelo Dokploy na criação: numa reinstalação, leia os novos em cada serviço.

**Postgres 17 (não 18):** produção, dev (`docker-compose.yml`) e `docker-compose.prod.yml` usam `postgres:17` (Debian).
Não suba para 18+ sem planejar: a imagem 18 mudou o `PGDATA` padrão (`/var/lib/postgresql/18/docker`, volume em
`/var/lib/postgresql`), então um volume montado em `/var/lib/postgresql/data` deixa de ser usado (banco "vazio").
Qualquer troca de major exige dump/restore (`pg_dump -Fc` → `pg_restore` no volume novo).

Modelo das variáveis: [`.env.prod.example`](../.env.prod.example) (só placeholders; valores reais **só** no Environment do Dokploy).

### Painel do Dokploy e firewall

- **Painel:** `https://painellider.postomolas.com.br` (registro A na Locaweb → `189.11.186.127`), configurado em
  *Settings → Web Server* (domínio + HTTPS + Let's Encrypt; o Dokploy exige um e-mail para o Let's Encrypt).
- **Porta 3000 fechada:** a publicação da porta do painel foi removida do serviço Swarm `dokploy`
  (`docker service update --publish-rm 'published=3000,target=3000,protocol=tcp,mode=host' dokploy`).
  `http://189.11.186.127:3000` não responde mais; o painel só existe pelo domínio (via Traefik).
- **ufw ativo** (entrada bloqueada por padrão, saída liberada). Liberadas só: `22/tcp`, `80/tcp`, `443/tcp`, `443/udp`
  (HTTP/3 do Traefik). Isso fecha as portas do Swarm (2377/tcp, 7946/tcp+udp, 4789/udp), desnecessárias num nó único.
  Atenção: portas publicadas por containers (`-p`/publish) **ignoram o ufw** (o Docker escreve direto no iptables);
  para fechar uma delas é preciso remover a publicação, não basta regra no ufw. Banco, PgBouncer e RustFS não têm
  porta publicada (só rede interna `dokploy-network` / Traefik).
- Ao mexer no ufw: libere a `22/tcp` **antes** de qualquer outra coisa, confira com `ufw show added`, e mantenha a
  sessão SSH aberta enquanto testa uma nova conexão.

**Emergência (domínio/certificado do painel quebrado):** acesse o painel por túnel SSH, sem abrir porta pública:

```bash
# 1) no servidor: ponte temporária só em 127.0.0.1 (o host não alcança IPs da overlay direto)
ssh root@189.11.186.127 "docker run --rm -d --name painel-tunnel --network dokploy-network \
  -p 127.0.0.1:3000:3000 alpine/socat:1.8.0.3 tcp-listen:3000,fork,reuseaddr tcp-connect:dokploy:3000"
# 2) no seu computador: túnel e abrir http://localhost:3000
ssh -N -L 3000:127.0.0.1:3000 root@189.11.186.127
# 3) ao terminar: remover a ponte
ssh root@189.11.186.127 "docker rm -f painel-tunnel"
```

Se precisar republicar a porta temporariamente (ela **fica pública**, o ufw não segura):
`docker service update --publish-add 'published=3000,target=3000,protocol=tcp,mode=host' dokploy`,
corrija o domínio em *Settings → Web Server* e remova de novo com `--publish-rm` (comando acima).

## Ordem do deploy

1. Postgres (serviço de banco) → 2. PgBouncer (application Docker image) → 3. RustFS + bucket →
4. Application **api** → 5. Application **web** → 6. conferir e remover `ADMIN_PASSWORD`.

Todos no mesmo *Project* do Dokploy (mesma rede interna `dokploy-network`, onde os serviços se acham pelo *App Name*).

## 1. Postgres (serviço do Dokploy)

1. Project → **Create Service → Database → PostgreSQL**.
   - Name `molas-db` (o App Name final, com sufixo, é o **host interno**; veja em *Internal Credentials*).
   - Database Name `molas_lider`, User `molas`, Password forte, Docker Image **`postgres:17`** (o padrão do Dokploy é 18: troque).
     Use senha só com letras/números (ela entra em URLs: `@ : / ? # %` quebram a `DATABASE_URL` se não forem codificados).
2. **Sem External Port** (o banco não fica exposto).
3. Deploy. Anote da aba *Internal Credentials*: host interno (hoje `molasliderii-molasdb-spgc3v`), porta `5432`.
4. Extensão `pg_trgm`: criada pela primeira migration (`CREATE EXTENSION IF NOT EXISTS pg_trgm`); o usuário do serviço
   é o dono do banco, nada a fazer à mão.
5. Backups: configure em *Backups* do serviço (destino S3), diário.

## 2. PgBouncer (application, Docker image)

1. Project → **Create Service → Application**, Name `molas-pgbouncer`.
2. Provider **Docker**: Docker Image `edoburu/pgbouncer:v1.24.1-p1` (sem registry/credenciais).
3. Environment (exatas; `DB_HOST` = host interno do Postgres do passo 1, senha = a do banco):

   ```env
   DB_HOST=molasliderii-molasdb-spgc3v
   DB_PORT=5432
   DB_USER=molas
   DB_PASSWORD=<senha do banco: o usuário digita>
   LISTEN_PORT=5432
   POOL_MODE=transaction
   AUTH_TYPE=scram-sha-256
   MAX_CLIENT_CONN=200
   DEFAULT_POOL_SIZE=20
   MIN_POOL_SIZE=2
   RESERVE_POOL_SIZE=5
   RESERVE_POOL_TIMEOUT=3
   MAX_DB_CONNECTIONS=40
   SERVER_IDLE_TIMEOUT=300
   QUERY_WAIT_TIMEOUT=30
   IGNORE_STARTUP_PARAMETERS=extra_float_digits,options
   ```

4. **Sem domínio e sem porta publicada** (só a rede interna). Deploy.
5. Host interno = App Name do pgbouncer (hoje `molasliderii-molaspgbouncer-ubfmxb`), porta `5432`: vai na `DATABASE_URL` da api.
6. Conferir (terminal do container): `pg_isready -h 127.0.0.1 -p 5432` → `accepting connections`.

Por que e como:

- `pgbouncer=true` na `DATABASE_URL`: o Prisma não usa prepared statements nomeados (incompatíveis com transaction mode)
  e envolve cada query em `BEGIN; DEALLOCATE ALL; …; COMMIT` (idas e voltas extras, desprezíveis na rede interna).
- Migrations (`prisma migrate deploy`) precisam de sessão/advisory lock, que o transaction mode não garante: por isso
  `DIRECT_URL` vai **direto no Postgres** e o entrypoint **falha** sem ela.
- A API **não sobe** se `DATABASE_URL` não tiver `?pgbouncer=true`, se `DIRECT_URL` tiver, ou se forem iguais.
- Pool: Prisma → pgbouncer `connection_limit=10` por processo; pgbouncer → postgres `DEFAULT_POOL_SIZE` 20,
  `MAX_DB_CONNECTIONS` 40 (Postgres padrão: `max_connections` 100). Fila: `QUERY_WAIT_TIMEOUT` 30 s, depois erro.

## 3. RustFS + bucket (storage dos anexos)

1. Project → Create Service → **Compose** (Docker Compose), Name `molas-rustfs`. Provider **Raw**, com o compose
   (mesma imagem/config do dev e do jb):

   ```yaml
   services:
     rustfs:
       image: rustfs/rustfs:1.0.7
       restart: unless-stopped
       command: /data
       environment:
         RUSTFS_ACCESS_KEY: ${RUSTFS_ACCESS_KEY:?defina RUSTFS_ACCESS_KEY}
         RUSTFS_SECRET_KEY: ${RUSTFS_SECRET_KEY:?defina RUSTFS_SECRET_KEY}
         RUSTFS_ADDRESS: 0.0.0.0:9000
         RUSTFS_CONSOLE_ADDRESS: 0.0.0.0:9001
         RUSTFS_CONSOLE_ENABLE: "true"
       expose: ["9000", "9001"]
       volumes:
         - rustfs_data:/data
       healthcheck:
         test: ["CMD", "curl", "-fsS", "-o", "/dev/null", "http://127.0.0.1:9000/health"]
         interval: 10s
         timeout: 5s
         retries: 20
   volumes:
     rustfs_data:
   ```

2. Environment: `RUSTFS_ACCESS_KEY=` e `RUSTFS_SECRET_KEY=` (credenciais de admin do console: o usuário digita).
3. Domains (service name `rustfs`, manual): `s3lider.postomolas.com.br` → porta **9000**; `storagelider.postomolas.com.br`
   → porta **9001**; path `/`, HTTPS com Let's Encrypt. Deploy. Conferir: `https://s3lider.postomolas.com.br/health` → 200.
4. No console (`https://storagelider.postomolas.com.br`), crie o bucket **`molas-lider`** (privado; sem versão/bloqueio/cota)
   e uma access key para a API (sem expiração). O campo da chave secreta não deixa copiar: digite/cole uma gerada por
   você e guarde-a antes de enviar.
5. Essas chaves vão **só** no Environment da api (`S3_ACCESS_KEY`/`S3_SECRET_KEY`).

A API guarda os **documentos de colaboradores e clientes** no bucket (chave `{modulo}/{id}/{anexoId}-{nome}`); upload e
download passam pela API, o bucket fica privado. Sem `S3_*` a API sobe, mas as rotas de arquivo respondem **503**.
A API fala com o S3 pelo domínio público (`S3_ENDPOINT=https://s3lider.postomolas.com.br`). **A API de dev nunca aponta
para o storage de produção.**

## 4. Application "api" (apps/api)

**Arquivos:** `apps/api/Dockerfile` (multi-stage, contexto = raiz, node:22-slim + pnpm via corepack: install completo →
tsup → install só de produção → imagem final sem fontes/devDeps, usuário `node` não-root, `EXPOSE 3333`),
`apps/api/docker/entrypoint.sh`, `.dockerignore` (raiz).

**Dokploy:**

1. Create Service → **Application**, Name `molas-api`. Provider **Git**: Repository URL
   `git@github.com:OmannaGod/molas_lider_II.git`, Branch `main`, SSH Key `github-molas-lider-ii`.
2. Build Type **Dockerfile**: Docker File `apps/api/Dockerfile`, Docker Context Path `.` (raiz).
3. Environment: tabela abaixo (modelo em `.env.prod.example`, bloco API). O editor do Dokploy só desenha as linhas visíveis:
   role até o fim para conferir as últimas (`S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE`).
4. Domains: host `lider.postomolas.com.br`, path **`/api`**, **sem strip path**, container port **3333**, HTTPS ligado.
5. Deploy. Conferir no log: `All migrations have been successfully applied` (ou `No pending migrations to apply`),
   `Bootstrap: ...` e `Server listening at http://…:3333`.
6. Login em `https://lider.postomolas.com.br`. Em seguida **remova `ADMIN_PASSWORD`** (e `ADMIN_EMAIL`) do Environment.

**O que o container faz ao subir** (`entrypoint.sh`, falha em qualquer passo = container não sobe):

1. `prisma migrate deploy` via `DIRECT_URL` (só migrations novas; nunca reseta).
2. `node dist/bootstrap.js` (idempotente, roda a **todo start**):
   - sempre: sincroniza o catálogo de permissões no grupo **Administrador**;
   - **só se não existir nenhum usuário no grupo Administrador** (instalação nova): cria o admin com
     `ADMIN_NAME`/`ADMIN_EMAIL`/`ADMIN_PASSWORD`;
   - nunca altera senha/e-mail de admin existente, nunca promove usuário comum (se não há admin mas o `ADMIN_EMAIL`
     já é de um usuário, falha com mensagem clara).
   - Rodar à mão (terminal do container): `node /app/apps/api/dist/bootstrap.js`.
3. `node dist/server.js` (escuta em `0.0.0.0:3333`; a app usa `DATABASE_URL` = pgbouncer).

**Healthcheck:** `GET /api/health` exige sessão de admin (só o login é público), então o `HEALTHCHECK` do Docker aceita
**200 ou 401** (processo e roteamento de pé). Para checar o banco, use `/api/health` logado como admin.

**Build/teste local:**

```bash
docker build -f apps/api/Dockerfile -t molas-api .          # contexto = raiz do monorepo
docker run --rm -p 3399:3333 --env-file api.env molas-api   # api.env com as variáveis abaixo
curl -i http://127.0.0.1:3399/api/health                     # 401 = de pé
```

## 5. Application "web" (apps/web)

SPA estática (Vite) servida por **nginx:alpine** na porta **80**. O front chama a API na **mesma origem**
(`/api/...` relativo): sem CORS nem cookie cross-site em produção.

**Arquivos:** `apps/web/Dockerfile` (multi-stage: node 22 + pnpm via corepack → nginx) e `apps/web/nginx.conf`.

**Dokploy:**

1. Create Service → **Application**, Name `molas-web`. Provider **Git** (SSH): mesmo repositório, branch e SSH Key da api.
2. Build Type **Dockerfile**: Docker File `apps/web/Dockerfile`, Docker Context Path `.` (raiz).
3. Build args: nenhum (ou `VITE_API_URL=` vazio). Environment: nenhuma.
4. Domains: host `lider.postomolas.com.br`, path `/`, container port **80**, HTTPS ligado (Let's Encrypt).
   A api usa o mesmo host com path `/api`; o Traefik prioriza o path mais longo, então `/api` vai para a api.
5. Deploy. Conferir: `https://lider.postomolas.com.br/usuarios` abre o app (não 404) e o login funciona.
6. Opcional (api e web): Auto Deploy (webhook do GitHub) no push para `main`.

| Build arg | Padrão | Uso |
| --- | --- | --- |
| `VITE_API_URL` | vazio | Vazio = mesma origem. Só preencha se a API ficar em outro domínio (aí a API precisa liberar CORS/cookies para o domínio do web). |

`VITE_*` entra no bundle na hora do build: mudou, precisa rebuild. Nenhum segredo vai no web.

**nginx:** fallback SPA (`try_files $uri $uri/ /index.html`), `/assets/*` com `Cache-Control: public, max-age=31536000, immutable`,
`index.html` com `no-cache`, gzip, `server_tokens off`, `nosniff`/`X-Frame-Options: DENY`/`Referrer-Policy`.
`/api/*` que chegar no nginx responde **404** (sinal de roteamento errado no Traefik). Healthcheck em `GET /healthz` (200 `ok`).

```bash
docker build -f apps/web/Dockerfile -t molas-web .   # contexto = raiz do monorepo
docker run --rm -p 8080:80 molas-web                 # http://localhost:8080/usuarios → index.html
```

## Variáveis de produção (application "api")

Environment da application **api** no Dokploy. Nada disso vai no repositório (modelo: `.env.prod.example`).

| Variável | Exemplo | Obrigatória? | Observação |
| --- | --- | --- | --- |
| `DATABASE_URL` | `postgresql://molas:SENHA@molasliderii-molaspgbouncer-ubfmxb:5432/molas_lider?pgbouncer=true&connection_limit=10&pool_timeout=20` | sim | **Via pgbouncer** (host interno do pgbouncer). `?pgbouncer=true` obrigatório. |
| `DIRECT_URL` | `postgresql://molas:SENHA@molasliderii-molasdb-spgc3v:5432/molas_lider` | sim | **Direto no Postgres** (host interno do banco), sem `pgbouncer=true`. Migrations/bootstrap. |
| `BETTER_AUTH_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` | sim | ≥ 32 caracteres. Trocar invalida todas as sessões. |
| `BETTER_AUTH_URL` | `https://lider.postomolas.com.br` | sim | URL pública (https). A API usa `basePath /api/auth`. |
| `WEB_URL` | `https://lider.postomolas.com.br` | sim | Origem do front: CORS + `trustedOrigins` do login (mesma origem). |
| `TRUST_PROXY` | `1` | sim (atrás do Traefik) | 1 hop confiável para `X-Forwarded-For` (rate limit do login por IP real). |
| `NODE_ENV` | `production` | já vem na imagem | Em `production`: cookies `__Secure-…; Secure; HttpOnly; SameSite=Lax`. |
| `API_HOST` | `0.0.0.0` | já vem na imagem | |
| `API_PORT` | `3333` | já vem na imagem | Container port do domínio no Dokploy. |
| `LOG_LEVEL` | `info` | não | `fatal`…`trace`, `silent`. |
| `ADMIN_EMAIL` | `admin@exemplo.com.br` | só no 1º deploy | Admin inicial (só se não houver admin). |
| `ADMIN_PASSWORD` | `"senha forte"` (8–128, entre aspas) | só no 1º deploy | Remova depois do primeiro start. |
| `ADMIN_NAME` | `Administrador` | não | Padrão `Administrador`. |
| `LOGIN_IP_MAX_ATTEMPTS` | `20` | não | Tentativas por IP na janela. |
| `LOGIN_IP_WINDOW_MINUTES` | `15` | não | |
| `LOGIN_ACCOUNT_MAX_FAILURES` | `5` | não | Falhas seguidas no mesmo e-mail até bloquear. |
| `LOGIN_LOCK_BASE_MINUTES` | `15` | não | Bloqueio progressivo (dobra a cada repetição). |
| `LOGIN_LOCK_MAX_MINUTES` | `1440` | não | Teto do bloqueio. |
| `S3_ENDPOINT` | `https://s3lider.postomolas.com.br` | sim p/ anexos | Sem as `S3_*` a API sobe, mas as rotas de arquivo respondem 503. |
| `S3_REGION` | `us-east-1` | não | Padrão `us-east-1`. |
| `S3_BUCKET` | `molas-lider` | sim p/ anexos | Bucket privado criado no RustFS (passo 3). |
| `S3_ACCESS_KEY` | (do RustFS do Dokploy) | sim p/ anexos | Segredo: só no Environment do Dokploy. |
| `S3_SECRET_KEY` | (do RustFS do Dokploy) | sim p/ anexos | Segredo: só no Environment do Dokploy. |
| `S3_FORCE_PATH_STYLE` | `true` | não | Padrão `true` (RustFS). |

PgBouncer: variáveis no passo 2 (application **pgbouncer**). Web: nenhuma (só o build arg `VITE_API_URL`, vazio).

**Servidor:** 1 vCPU / 3.8 GB + swap 2 GB (`/swapfile`, `vm.swappiness=10`). O build usa cache do store do pnpm (BuildKit).

## Alternativa: VPS sem Dokploy (`docker-compose.prod.yml`)

Sobe `postgres` (sem porta pública) + `pgbouncer` + `api` + `web` numa rede interna; monta `DATABASE_URL`/`DIRECT_URL`
sozinho a partir de `POSTGRES_*`. Portas publicadas só em 127.0.0.1 por padrão (API 3333, web 8080→80;
`API_PORT`, `API_PUBLISH`, `WEB_PORT`, `WEB_PUBLISH`). RustFS/S3 é externo (`S3_*`). Pool ajustável por
`DB_CONNECTION_LIMIT`, `PGBOUNCER_DEFAULT_POOL_SIZE`, `PGBOUNCER_MAX_DB_CONNECTIONS`, `PGBOUNCER_MAX_CLIENT_CONN`.

```bash
cp .env.prod.example .env.prod   # preencha (nunca commitar; .env.prod é ignorado pelo git)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
docker compose -f docker-compose.prod.yml logs -f api   # "All migrations have been successfully applied" / "Bootstrap: ..."
```

## Dev (local)

`docker compose up -d` sobe postgres (`postgres:17`, volume `molas_pgdata17`) + pgbouncer + rustfs (+ `rustfs-init`, que cria
o bucket `molas-lider`). O volume antigo `molas_pgdata` (pg16) não é mais usado; foi migrado por dump/restore.
Portas só em 127.0.0.1 (postgres 5432, pgbouncer 6432, S3 9000, console 9001). Variáveis: `.env` a partir de `.env.example`.
Testes usam o banco `molas_lider_test` e o bucket `molas-lider-test`.
