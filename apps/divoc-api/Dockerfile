# ============================================================
# DIVOC API · Dockerfile
# Targets:
#   development  — source bind-mounted, tsx watch
#   builder      — compiles TypeScript to dist/
#   production   — minimal runtime image, no dev deps
# ============================================================

# ---- Base: native build tools needed by argon2 + Prisma ----
FROM node:22.23.2-alpine AS base
RUN apk add --no-cache python3 make g++ openssl
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

# ---- Deps layer (shared by dev and builder) ----
FROM base AS deps
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/db/package.json ./packages/db/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/ui/package.json ./packages/ui/
COPY apps/divoc-api/package.json ./apps/divoc-api/
RUN pnpm install --frozen-lockfile

# ---- Development: source bind-mounted via docker-compose ----
FROM deps AS development
COPY packages/ ./packages/
COPY apps/divoc-api/ ./apps/divoc-api/
RUN pnpm --filter @divoc/db generate
WORKDIR /app/apps/divoc-api
CMD ["pnpm", "dev"]

# ---- Builder: compiles TS → dist/ ----
FROM deps AS builder
COPY packages/ ./packages/
COPY apps/divoc-api/ ./apps/divoc-api/
RUN pnpm --filter @divoc/db generate
RUN pnpm --filter @divoc/db build
RUN pnpm --filter @divoc/shared-types build
WORKDIR /app/apps/divoc-api
RUN pnpm build

# ---- Production: lean runtime image ----
FROM node:22.23.2-alpine AS production
ARG DIVOC_RELEASE_SHA=unknown
LABEL org.opencontainers.image.title="DIVOC API" \
      org.opencontainers.image.revision="${DIVOC_RELEASE_SHA}" \
      com.cdivoc.runtime.node="22.23.2"
RUN apk add --no-cache openssl
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/db/package.json ./packages/db/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/ui/package.json ./packages/ui/
COPY apps/divoc-api/package.json ./apps/divoc-api/
RUN pnpm install --frozen-lockfile --prod

# Copy compiled output and Prisma schema
COPY --from=builder /app/apps/divoc-api/dist ./apps/divoc-api/dist
COPY --from=builder /app/apps/divoc-api/private ./apps/divoc-api/private
COPY --from=builder /app/packages/db/prisma ./packages/db/prisma
COPY --from=builder /app/packages/db/dist ./packages/db/dist
COPY --from=builder /app/packages/shared-types/dist ./packages/shared-types/dist
COPY --from=builder /app/node_modules/.pnpm ./node_modules/.pnpm
RUN sed -i 's#./src/index.ts#./dist/index.js#g' \
    packages/db/package.json \
    packages/shared-types/package.json
RUN pnpm --filter @divoc/db generate

WORKDIR /app/apps/divoc-api
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/server.js"]
