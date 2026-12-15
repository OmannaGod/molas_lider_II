# Molas Líder

Monorepo pnpm: `apps/api` (Fastify + Prisma + Better Auth), `apps/web` (React + Vite), `packages/shared` (Zod/tipos).

## Subir do zero

Requisitos: Node 22+, pnpm 11, Docker Desktop rodando. Portas livres: 5432, 6432, 3333, 5173.

```bash
cp .env.example .env      # troque senhas e gere BETTER_AUTH_SECRET (comando no arquivo)
pnpm install
pnpm db:up                # postgres 16 + pgbouncer (transaction) na 6432
pnpm db:deploy            # aplica migrations (direto no postgres, DIRECT_URL)
pnpm db:seed              # permissões, grupo Administrador e admin do .env (idempotente)
pnpm dev                  # api :3333 + web :5173
```

Login: `ADMIN_EMAIL` / `ADMIN_PASSWORD` do `.env`.
A API escuta só nesta máquina: em dev `API_HOST=localhost` (127.0.0.1 e ::1; sem a variável, só 127.0.0.1). Use `0.0.0.0` só se outra máquina da rede precisar acessar.
Banco: **PgBouncer obrigatório** (dev e produção). A app usa `DATABASE_URL` → pgbouncer `127.0.0.1:6432` com `?pgbouncer=true`
(a API não sobe sem); migrations/seed usam `DIRECT_URL` → postgres `127.0.0.1:5432`. Não use `localhost` nas URLs do banco
(no Windows cada conexão nova espera ~2 s tentando IPv6). Produção: `docker-compose.prod.yml` e `docs/deploy.md`.
Portas em conflito com outro projeto local (ex.: jb_peixaria rodando)? Troque `POSTGRES_PORT`/`PGBOUNCER_PORT`/`RUSTFS_PORT`
(e as URLs) só no seu `.env`.
Conta bloqueada por excesso de tentativas: `pnpm login:unlock <email>`.
Senha do admin diferente do `.env` (ex.: trocou `ADMIN_PASSWORD`)? `pnpm admin:reset-password` (só dev; derruba as sessões dele).
`ADMIN_PASSWORD` vai **entre aspas** no `.env` (sem aspas, `#` vira comentário e corta a senha).

Outros: `pnpm typecheck`, `pnpm test` (API usa o banco `molas_lider_test`, criado pelo init do compose), `pnpm build`, `pnpm db:migrate` (nova migration em dev).
Contrato da API: [apps/api/API.md](apps/api/API.md).
