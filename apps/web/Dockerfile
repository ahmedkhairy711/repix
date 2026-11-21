# syntax=docker/dockerfile:1.7
# Production multi-stage image for @repix/web (React 19 + Vite SPA + embedded Copilot widget).
# Build from repository root:
#   docker build -f apps/web/Dockerfile -t repix-web:latest .

FROM node:24-slim AS builder
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@12.16.1 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/embed-sdk/package.json packages/embed-sdk/package.json
COPY packages/chrome-extension/package.json packages/chrome-extension/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

RUN pnpm install --frozen-lockfile --filter @repix/web... --filter @repix/copilot-widget...

COPY packages/contracts packages/contracts
COPY packages/embed-sdk packages/embed-sdk
COPY apps/web apps/web

ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN pnpm --filter @repix/contracts build \
  && pnpm --filter @repix/copilot-widget build \
  && pnpm --filter @repix/web build

FROM nginx:1.27-alpine AS runner

COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1/nginx-health >/dev/null || exit 1
