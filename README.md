# Repix

> **Conversations into Customers.**
> Multi-tenant B2B SaaS platform unifying **WhatsApp Business (Cloud API)** and **Facebook Messenger** conversations into one inbox — with grounded AI answers, lead capture, and human handoff.

---

## Architecture & Key Decisions

Repix is organized as a **split-ready pnpm + Turborepo monorepo** governed by **GitHub Spec Kit** (Spec-Driven Development):

- **[ADR-0001 — Monorepo vs Separate FE/BE Repos](./docs/adr/0001-monorepo-vs-polyrepo.md):** Single monorepo with strict package isolation (`@repix/api` and `@repix/web` share zero code except `@repix/contracts`), atomic vertical-slice PRs, and independent build/deploy artifacts.
- **[ADR-0002 — React 19 + Vite 8 SPA vs Next.js](./docs/adr/0002-react-vite-vs-nextjs.md):** Authenticated multi-tenant workspace SPA backed by a single authoritative NestJS modular monolith (`/api/v1`) — avoiding split backend security boundaries and SSR hydration overhead on RTL/realtime chat views.
- **[Project Constitution](./.specify/memory/constitution.md):** Ten non-negotiable engineering principles (tenant isolation, security/privacy by default, provider abstraction, async idempotent webhooks, grounded AI, human override, modular monolith, critical-path testing, RTL/accessibility, observability & cost controls).

```mermaid
flowchart LR
  Meta["Meta Channels\n(WhatsApp Cloud API · Messenger)"] -- "Signed Webhooks" --> API["@repix/api\n(NestJS 12 Modular Monolith)"]
  Web["@repix/web\n(React 19 + Vite 8 SPA)"] -- "REST /api/v1" --> API
  Web -. "DTOs & Enums" .-> Contracts["@repix/contracts"]
  API -. "DTOs & Enums" .-> Contracts
  API --> PG[("PostgreSQL 17\n(Prisma · tenant_id)")]
  API --> Redis[("Redis 8 + BullMQ\n(Async Workers)")]
```

---

## Repository Structure

```text
repix/
├── .agents/skills/              # Spec Kit agent skills (/speckit-*)
├── .github/                     # GitHub Actions CI, PR/Issue templates, Dependabot
├── .husky/                      # pre-commit (lint-staged) & commit-msg (commitlint)
├── .specify/                    # Spec Kit constitution, templates, scripts & workflows
│   └── memory/constitution.md   # Highest-priority engineering constitution (v1.0.0)
├── apps/
│   ├── api/                     # @repix/api — NestJS 12 modular monolith (REST + Vitest + Supertest)
│   └── web/                     # @repix/web — React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui
├── packages/
│   └── contracts/               # @repix/contracts — Zero-dep shared DTOs, envelopes & enums
├── docs/
│   ├── adr/                     # Architecture Decision Records
│   ├── brand/                   # Brand Identity v1.0 guidelines, assets & design tokens
│   └── product/                 # Execution Plan v2 (AR), Product Brief (EN) & Open Decisions
├── AGENTS.md                    # Workspace engineering & AI coding agent rules
├── docker-compose.yml           # Local PostgreSQL 17 & Redis 8
├── .oxlintrc.json               # Type-aware oxlint rules & workspace boundary enforcement
├── .prettierrc.json             # Workspace formatting rules
└── turbo.json                   # Turborepo task pipeline
```

---

## Tech Stack

| Layer                       | Technology                                                                |
| :-------------------------- | :------------------------------------------------------------------------ |
| **Monorepo & Tasks**        | `pnpm` Workspaces + Catalogs, `Turborepo`                                 |
| **Frontend (`@repix/web`)** | React 19, TypeScript, Vite 8, Tailwind CSS v4, shadcn/ui, Lucide          |
| **Backend (`@repix/api`)**  | NestJS 12 (ESM), REST (`/api/v1`), OpenAPI/Swagger                        |
| **Data & Queues**           | PostgreSQL 17 + Prisma, Redis 8 + BullMQ                                  |
| **Linting & Formatting**    | `oxlint` (type-aware via `oxlint-tsgolint`), Prettier, EditorConfig       |
| **Testing**                 | Vitest, Testing Library, Supertest, Playwright (E2E journeys)             |
| **Git & CI Gates**          | Husky, `lint-staged`, `commitlint` (Conventional Commits), GitHub Actions |

---

## Getting Started

### Prerequisites

- **Node.js** `>= 24` (`.nvmrc` included; enable pnpm via `corepack enable pnpm`)
- **Docker** (for local PostgreSQL 17 and Redis 8)
- **Specify CLI** (`uv tool install specify-cli`) when running Spec Kit CLI commands directly

### Setup & Run

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Copy local environment templates
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# 3. Start local PostgreSQL & Redis (optional until DB/queue specs land)
pnpm infra:up

# 4. Start API (:3000) and Web (:5173) in watch mode
pnpm dev
```

### Quality Gates

```bash
pnpm check          # Format check + Lint + Typecheck + Unit tests + API E2E + Build
pnpm lint           # Type-aware oxlint (--deny-warnings) across all packages
pnpm format         # Format entire workspace with Prettier
pnpm test           # Run unit & component tests
pnpm test:e2e       # Run API HTTP e2e tests
```

---

## Spec-Driven Development Workflow (Spec Kit)

Every feature in [`docs/product/product-brief.md`](./docs/product/product-brief.md) (`F01`–`F18`) follows the Spec Kit workflow before writing application code:

1. `/speckit-constitution` — Review or amend [`.specify/memory/constitution.md`](./.specify/memory/constitution.md)
2. `/speckit-specify` — Author the feature specification (`specs/NNN-<slug>/spec.md`)
3. `/speckit-clarify` — Resolve ambiguities (permissions, channel rules, AI edge cases)
4. `/speckit-plan` — Produce the technical plan & data/API contracts
5. `/speckit-tasks` — Generate dependency-ordered, verifiable tasks
6. `/speckit-analyze` — Cross-check consistency across spec, plan, tasks & constitution
7. `/speckit-implement` — Execute tasks with tests & tenant-isolation verification
8. `/speckit-converge` — Audit remaining gaps against the spec

---

## Documentation Index

- [Product & Engineering Execution Plan v2.0 (Arabic)](./docs/product/execution-plan.md)
- [Product Brief & Feature Backlog (English)](./docs/product/product-brief.md)
- [Open & Resolved Decisions](./docs/product/decisions.md)
- [Brand & UI Guidelines v1.0](./docs/brand/brand-guidelines.md)
- [Design Tokens Reference](./docs/brand/design-tokens.md)
- [Root Engineering Rules (`AGENTS.md`)](./AGENTS.md) · [API Rules](./apps/api/AGENTS.md) · [Web Rules](./apps/web/AGENTS.md) · [Contracts Rules](./packages/contracts/AGENTS.md)
- [Security Policy](./SECURITY.md)
