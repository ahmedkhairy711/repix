# syntax=docker/dockerfile:1.7
# Production multi-stage image for @repix/api (NestJS modular monolith + Prisma + BullMQ).
# Build from repository root:
#   docker build -f apps/api/Dockerfile -t repix-api:latest .

FROM node:24-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable \
  && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/embed-sdk/package.json packages/embed-sdk/package.json
COPY packages/chrome-extension/package.json packages/chrome-extension/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/prisma.config.ts

RUN pnpm install --frozen-lockfile --filter @repix/api...

COPY packages/contracts packages/contracts
COPY apps/api apps/api

RUN pnpm --filter @repix/contracts build \
  && pnpm --filter @repix/api prisma:generate \
  && pnpm --filter @repix/api build \
  && pnpm --filter @repix/api deploy --prod --legacy /prod/api \
  && cp -r apps/api/dist /prod/api/dist \
  && cp -r apps/api/prisma /prod/api/prisma \
  && cp apps/api/prisma.config.ts /prod/api/prisma.config.ts

FROM base AS migrator
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder /app/apps/api ./apps/api
WORKDIR /app/apps/api
USER node
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

FROM node:24-slim AS runner
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g prisma@7.10.1 --no-audit --no-fund \
  && npm cache clean --force
ENV NODE_ENV=production
ENV PORT=3000
WORKDIR /app

COPY --from=builder --chown=node:node /prod/api ./
RUN ln -s /usr/local/lib/node_modules/prisma /app/node_modules/prisma
COPY --chown=node:node --chmod=755 apps/api/docker-entrypoint.sh /app/docker-entrypoint.sh

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/v1/health/ready').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/app/docker-entrypoint.sh"]
CMD ["node", "dist/main.js"]
