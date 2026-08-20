# ============================================================
# divoc-ops · Dockerfile
# Builds the React/Vite ops panel and serves with Caddy static.
# ============================================================

FROM node:22.23.2-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/realtime-client/package.json ./packages/realtime-client/
COPY packages/ui/package.json ./packages/ui/
COPY packages/ui-tokens/package.json ./packages/ui-tokens/
COPY apps/divoc-ops/package.json ./apps/divoc-ops/
RUN pnpm install --frozen-lockfile

COPY packages/shared-types/ ./packages/shared-types/
COPY packages/realtime-client/ ./packages/realtime-client/
COPY packages/ui/ ./packages/ui/
COPY packages/ui-tokens/ ./packages/ui-tokens/
COPY apps/divoc-ops/ ./apps/divoc-ops/

WORKDIR /app/apps/divoc-ops
RUN pnpm build

# ---- Static file server ----
FROM caddy:2-alpine AS production
COPY --from=builder /app/apps/divoc-ops/dist /srv/divoc-ops

# SPA fallback
RUN printf ':80 {\n  root * /srv/divoc-ops\n  try_files {path} /index.html\n  file_server\n  encode gzip zstd\n}\n' > /etc/caddy/Caddyfile

EXPOSE 80
