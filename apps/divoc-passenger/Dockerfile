# ============================================================
# divoc-passenger · Dockerfile
# Builds the React/Vite app and serves with Caddy static.
# ============================================================

FROM node:22.23.2-alpine AS builder
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/ui/package.json ./packages/ui/
COPY packages/ui-tokens/package.json ./packages/ui-tokens/
COPY apps/divoc-passenger/package.json ./apps/divoc-passenger/
RUN pnpm install --frozen-lockfile

COPY packages/shared-types/ ./packages/shared-types/
COPY packages/ui/ ./packages/ui/
COPY packages/ui-tokens/ ./packages/ui-tokens/
COPY apps/divoc-passenger/ ./apps/divoc-passenger/

WORKDIR /app/apps/divoc-passenger
RUN pnpm build

# ---- Static file server ----
FROM caddy:2-alpine AS production
COPY --from=builder /app/apps/divoc-passenger/dist /srv/divoc-passenger

# SPA fallback: all routes → index.html
RUN printf ':80 {\n  root * /srv/divoc-passenger\n  try_files {path} /index.html\n  file_server\n  encode gzip zstd\n}\n' > /etc/caddy/Caddyfile

EXPOSE 80
