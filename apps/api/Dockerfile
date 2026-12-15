# syntax=docker/dockerfile:1
# API (Fastify + Prisma). Contexto de build = RAIZ do monorepo:
#   docker build -f apps/api/Dockerfile -t molas-api .

FROM node:22-slim AS base
# openssl: exigido pelos engines do Prisma (debian-openssl-3.0.x)
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN npm install -g corepack@latest --no-fund --no-audit && corepack enable
WORKDIR /app
# manifests primeiro: a camada do install só refaz quando dependências mudam
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
# schema antes do install: o postinstall da API roda `prisma generate`
COPY apps/api/prisma apps/api/prisma

# ---------- build: deps completas + tsup ----------
FROM base AS build
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @molas/api...
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @molas/api build

# ---------- deps de produção (inclui prisma CLI p/ migrate deploy e client gerado) ----------
FROM base AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter @molas/api...

# ---------- imagem final ----------
FROM node:22-slim AS runtime
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=3333
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=prod-deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=prod-deps /app/packages/shared ./packages/shared
COPY apps/api/package.json ./apps/api/
COPY apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --chmod=755 apps/api/docker/entrypoint.sh /usr/local/bin/api-entrypoint
USER node
EXPOSE 3333
# /api/health exige sessão de admin (regra: só o login é público). 401 = processo e rotas de pé.
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||3333)+'/api/health').then(r=>process.exit([200,401].includes(r.status)?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["api-entrypoint"]
