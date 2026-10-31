# `@repix/web`

Repix web application built with **React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + shadcn/ui**.

## Quick Start

```bash
# Optional local env overrides
cp apps/web/.env.example apps/web/.env

# Start Vite dev server on http://localhost:5173 (proxies /api → :3000)
pnpm dev:web
```

## Scripts

- `pnpm --filter @repix/web dev` — Vite dev server with HMR
- `pnpm --filter @repix/web lint` — Type-aware `oxlint` (`--deny-warnings`, React + JSX-a11y)
- `pnpm --filter @repix/web typecheck` — `tsc -b --noEmit`
- `pnpm --filter @repix/web test` — Component & unit tests (`Vitest` + Testing Library)
- `pnpm --filter @repix/web build` — Production bundle to `dist/`

See [`AGENTS.md`](./AGENTS.md), [`docs/brand/brand-guidelines.md`](../../docs/brand/brand-guidelines.md), and [`docs/brand/design-tokens.md`](../../docs/brand/design-tokens.md).
