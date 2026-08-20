# ============================================================
# cdivoc-web · Dockerfile
# Builds the React/Vite app and serves with Caddy static.
# ============================================================

FROM node:22.23.2-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/ui/package.json ./packages/ui/
COPY packages/ui-tokens/package.json ./packages/ui-tokens/
COPY apps/cdivoc-web/package.json ./apps/cdivoc-web/
RUN pnpm install --frozen-lockfile

COPY packages/shared-types/ ./packages/shared-types/
COPY packages/ui/ ./packages/ui/
COPY packages/ui-tokens/ ./packages/ui-tokens/
COPY apps/cdivoc-web/ ./apps/cdivoc-web/

WORKDIR /app/apps/cdivoc-web
RUN pnpm build

# ---- Static file server ----
FROM caddy:2-alpine AS production
ARG DIVOC_RELEASE_SHA=unknown
LABEL org.opencontainers.image.title="DIVOC public website" \
      org.opencontainers.image.revision="${DIVOC_RELEASE_SHA}" \
      com.cdivoc.build.node="22.23.2"
COPY --from=builder /app/apps/cdivoc-web/dist /srv/cdivoc-web

# SPA fallback: all routes → index.html
RUN printf ':80 {\n  root * /srv/cdivoc-web\n  try_files {path} /index.html\n  file_server\n  encode gzip zstd\n}\n' > /etc/caddy/Caddyfile

EXPOSE 80
