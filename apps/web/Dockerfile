# Front (SPA) servido pelo nginx. Contexto de build = raiz do monorepo:
#   docker build -f apps/web/Dockerfile -t molas-web .
# VITE_API_URL vazio (padrão) = a API está na mesma origem (/api roteado pelo proxy).

FROM node:22-slim AS build
WORKDIR /repo
RUN corepack enable

# Manifestos primeiro: a camada do install só refaz quando as dependências mudam.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter "@molas/web..."

COPY packages/shared packages/shared
COPY apps/web apps/web

ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter @molas/web build

FROM nginx:1.29-alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q --spider http://127.0.0.1/healthz || exit 1
