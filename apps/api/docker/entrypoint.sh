#!/bin/sh
# Entrypoint da API em produção: migrations -> bootstrap (permissões/admin inicial) -> API.
set -e
cd /app/apps/api

# A app fala com o pgbouncer (DATABASE_URL ?pgbouncer=true); migrations e bootstrap precisam de conexão
# direta no postgres (advisory lock / sessão), que o transaction mode do pgbouncer não garante.
if [ -z "$DIRECT_URL" ]; then
  echo "DIRECT_URL ausente: defina a URL direta do postgres (sem pgbouncer) para migrations." >&2
  exit 1
fi

./node_modules/.bin/prisma migrate deploy
node dist/bootstrap.js
exec node dist/server.js
