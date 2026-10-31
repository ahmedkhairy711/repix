# `@repix/api`

Repix backend modular monolith built with **NestJS 12 + TypeScript (ESM)**.

## Quick Start

```bash
# Copy local env template
cp apps/api/.env.example apps/api/.env

# Start local PostgreSQL & Redis (when database/queue features are active)
pnpm infra:up

# Run API in watch mode on http://localhost:3000/api/v1
pnpm dev:api
```

## Scripts

- `pnpm --filter @repix/api dev` — Watch mode
- `pnpm --filter @repix/api lint` — Type-aware `oxlint` (`--deny-warnings`)
- `pnpm --filter @repix/api typecheck` — TypeScript check
- `pnpm --filter @repix/api test` — Unit tests (`Vitest`)
- `pnpm --filter @repix/api test:e2e` — HTTP integration tests (`Vitest` + `Supertest`)
- `pnpm --filter @repix/api build` — Production build to `dist/`

See [`AGENTS.md`](./AGENTS.md) and [`src/modules/README.md`](./src/modules/README.md) for architecture and module boundaries.
