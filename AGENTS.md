# Repix — Workspace Engineering & Agent Rules

Repix ("Conversations into Customers") is a multi-tenant B2B SaaS platform that unifies WhatsApp Business Cloud API and Facebook Messenger conversations into one inbox with grounded AI answers, lead capture, and human handoff.

The highest-priority policy in this repository is [`.specify/memory/constitution.md`](./.specify/memory/constitution.md). If any instruction conflicts with the constitution, the constitution wins.

## 1. Spec-Driven Development Workflow (Mandatory)

Do **not** implement product features ad hoc. Every feature follows the GitHub Spec Kit lifecycle:

`constitution → specify → clarify → plan → tasks → analyze → implement → converge`

- Active feature specifications live under `specs/NNN-<feature-slug>/` (managed by Spec Kit skills: `/speckit-specify`, `/speckit-clarify`, `/speckit-plan`, `/speckit-tasks`, `/speckit-analyze`, `/speckit-implement`, `/speckit-converge`).
- Do not silently invent Meta API capabilities, pricing rules, or business logic Marked `TBD` in [`docs/product/decisions.md`](./docs/product/decisions.md). Surface ambiguities via `/speckit-clarify`.

## 2. Monorepo Boundaries

| Package            | Path                 | Role                                                     | Allowed Workspace Imports |
| :----------------- | :------------------- | :------------------------------------------------------- | :------------------------ |
| `@repix/api`       | `apps/api`           | NestJS modular monolith (REST + OpenAPI, Prisma, BullMQ) | `@repix/contracts`        |
| `@repix/web`       | `apps/web`           | React 19 + Vite 8 SPA (Tailwind v4 + shadcn/ui)          | `@repix/contracts`        |
| `@repix/contracts` | `packages/contracts` | Pure TypeScript DTO shapes, API envelopes, shared enums  | None (zero runtime deps)  |

- `@repix/web` MUST NEVER import from `@repix/api`, `@nestjs/*`, or `@prisma/*`.
- `@repix/api` MUST NEVER import from `@repix/web`.
- Keep both apps independently buildable and deployable so either could be extracted if organizational needs ever change (see [`docs/adr/0001-monorepo-vs-polyrepo.md`](./docs/adr/0001-monorepo-vs-polyrepo.md)).

## 3. Non-Negotiable Architecture & Security Rules

1. **Tenant Isolation:** Every tenant-owned record carries `tenant_id`. Resolve active tenant membership on the backend from authenticated session context — never trust a `tenantId` passed by the client alone. Every tenant-facing change requires cross-tenant negative tests.
2. **Authorization Everywhere:** Enforce role (`owner`, `admin`, `agent`) + tenant membership on every endpoint, not authentication alone.
3. **Secrets & Privacy:** Never commit secrets, tokens, or real customer PII in code, tests, or fixtures. Encrypt channel credentials at rest with a key stored outside PostgreSQL. Redact tokens and PII from logs.
4. **Official Channel APIs Only:** Use official WhatsApp Cloud API and Meta Messenger Platform behind `ChannelProvider` contracts. Never use personal WhatsApp, WhatsApp Web scraping, or browser automation.
5. **Async & Idempotent Webhooks:** Verify signature → validate payload → persist raw event (`externalEventId`) → enforce idempotency → return HTTP 200 fast → enqueue BullMQ job. Never run AI or outbound HTTP calls inside the webhook request handler.
6. **Grounded AI & Human Override:** AI answers strictly from approved tenant Knowledge Entries, never fabricates prices/availability/policies/medical advice, stops immediately on human takeover or customer request, and re-checks conversation state/version before sending so stale queued jobs cannot fire after handoff.
7. **No Premature Complexity:** Modular monolith only. Do not introduce microservices, GraphQL, Kubernetes, extra event buses, Next.js SSR, or Vector DB/RAG without a measured need and an approved ADR in `docs/adr/`.

## 4. Code Quality, Clean Code / SOLID, Naming & Git Standards

- **Clean Code & SOLID Architecture (Mandatory — Enforced by `oxlint`):**
  - **Single Responsibility & File Size Cap:** Never build 1,000+ line god-files. Target **≤ 350–400 logical lines** per production file (`max-lines` is enforced globally as an error in `.oxlintrc.json` with a hard ceiling of `max: 420` across all packages). Never add `oxlint-disable` to bypass `max-lines`, `max-depth`, `max-nested-callbacks`, or `max-classes-per-file` — decompose the module instead.
  - **Senior Frontend Patterns (`apps/web`):**
    - Separate page shells (`*-page.tsx`) from state/IO logic via focused **custom hooks** (`use-*.ts`, e.g., `use-host-bridge.ts`, `use-copilot-chat.ts`, `use-action-studio-data.ts`).
    - Extract **pure presentational components** per cohesive UI block (cards, tabs, editors, drawers) and **pure helper/formatter modules** (`.ts`) with co-located unit tests.
    - Prefer `key`-based state resets over `useEffect` state syncing; keep components shallow (`max-depth: 4`, `max-nested-callbacks: 3`).
    - Keep i18n dictionaries modular by feature domain under `apps/web/src/lib/i18n/domains/`.
  - **Backend Clean Modularity (`apps/api`):**
    - One class per production file (`max-classes-per-file: 1`, except grouped Swagger `**/dto/*.dto.ts`).
    - Extract pure domain builders, policies, session stores, and execution runners from NestJS orchestrator services so services stay focused and easy to unit-test.
- **File naming:** `kebab-case` for all files and folders (enforced by `oxlint` `unicorn/filename-case`).
- **Brand Logo (Vector SVG Only):** Never use `.png` or raster images for the Repix logo or app icon anywhere in the codebase. Always use the animatable vector `<RepixLogo />` / `<RepixMark />` components (`apps/web/src/components/brand/repix-logo.tsx`) or static vector `/logo.svg` and `/favicon.svg`.
- **TypeScript:** Strict mode (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`). No `any` (`typescript/no-explicit-any` is an error), no floating promises, exhaustive `switch` checks.
- **Logging:** `no-console` is enforced. Use NestJS `Logger` / Pino on the backend.
- **Testing:** Co-locate unit tests (`*.spec.ts` in API, `*.test.ts(x)` in Web) next to source files; place API HTTP integration/e2e suites in `apps/api/test/*.e2e-spec.ts`. Bug fixes start with a failing regression test.
- **Commits:** Conventional Commits enforced by `commitlint` (`feat(api): ...`, `fix(web): ...`, `docs(specs): ...`). Allowed scopes: `api`, `web`, `contracts`, `config`, `specs`, `docs`, `ci`, `deps`, `infra`, `release`.

## 5. Verification Commands

Run from repository root before concluding any implementation task:

- `pnpm check` — Full CI gate (`format:check` + `lint` + `typecheck` + `test` + `test:e2e` + `build`)
- `pnpm lint` / `pnpm lint:fix` — Type-aware `oxlint` with `--deny-warnings`
- `pnpm format` — Prettier write across workspace
- E2E suites delete every row in their database. Run them against a disposable one: `DATABASE_URL=postgresql://repix:repix@localhost:5433/repix_test?schema=public pnpm test:e2e`.
- `pnpm infra:up` / `pnpm infra:down` — Local PostgreSQL 17 & Redis 8 via Docker Compose
