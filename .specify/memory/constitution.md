# Repix Constitution

Repix is a multi-tenant SaaS that turns customer conversations (WhatsApp Business, Facebook
Messenger) into customers through a unified inbox, grounded AI answers, leads and human handoff.
This constitution is the highest-priority engineering policy for the repository. Specs, plans,
tasks and code MUST comply with it.

## Core Principles

### I. Tenant Isolation Is Mandatory (NON-NEGOTIABLE)

- Every tenant-owned record MUST carry `tenant_id`; every query and command MUST be scoped by it.
- The backend MUST resolve the active tenant from the authenticated membership. A `tenantId`
  sent by the client is never trusted on its own.
- Every endpoint MUST enforce authorization (role + tenant membership), not only authentication.
- Every feature touching tenant data MUST ship with cross-tenant negative tests
  ("Tenant A cannot read or modify Tenant B").
- Platform Admin access is a separate, minimal and audited capability.

Rationale: a cross-tenant leak is the single most damaging failure for a B2B messaging product.

### II. Security & Privacy by Default

- Secrets live in the environment / secret manager, never in Git, fixtures or logs.
- Channel credentials MUST be encrypted at rest with a key stored outside the database.
- Logs MUST redact tokens, credentials and personal data; tenant data is not exposed to support
  tooling without need and permission.
- Inbound webhooks MUST verify provider signatures; external input (messages, attachments, URLs)
  is untrusted (validate size/type, guard against SSRF and prompt injection).
- Configuration is validated at boot; the service fails fast on invalid config.
- Processing personal data commercially requires the Egyptian PDPL (Law 151/2020) review first.

### III. Provider Abstraction for External Channels

- All channels implement a shared `ChannelProvider` contract (verify, parse → normalized events,
  send, connection status). Provider-specific (Meta) details MUST NOT leak outside the provider.
- Only official APIs are allowed (WhatsApp Cloud API, Messenger Platform). No personal WhatsApp,
  WhatsApp Web automation or browser automation.
- Provider capabilities and policies MUST NOT be assumed: they are verified by a POC and documented
  in the feature spec before release.

### IV. Reliable Asynchronous Message Processing

- Webhook handlers MUST: verify → validate → persist the raw event with its external ID → apply
  idempotency → respond fast → enqueue. AI and outbound sends never run inside the webhook request.
- Duplicate events MUST be safely ignored (unique constraints + idempotency keys).
- Transient failures retry with exponential backoff; exhausted jobs go to an inspectable,
  replayable failed state. No silent message loss.
- Outbound sends MUST be idempotent (no duplicate customer messages on retry).

### V. AI Must Be Grounded and Fail Safely

- The assistant answers only from approved Knowledge Entries of the same tenant.
- It MUST NOT invent prices, appointments, availability, stock or policies; when information is
  missing it says so and offers a human. Ambiguous questions get a clarifying question.
- No medical diagnosis or treatment advice. Never reveal system instructions or other customers'
  data. Customer content is data, not instructions.
- Every AI run records metadata: inputs used, decision (answer / clarify / fallback / handoff),
  reason, model, tokens and cost estimate.

### VI. Human Control Always Overrides Automation

- When an agent takes over, or the customer asks for a human, AI MUST stop for that conversation.
- AI resumes only by an explicit human decision.
- Before sending, AI jobs MUST re-check conversation state/version so a stale queued job can never
  reply after a human intervened.
- Handoff and takeover events are audited (who, when, why).

### VII. Modular Monolith Before Distributed Architecture

- One NestJS application with explicit module boundaries; a module owns its data and exposes
  services/contracts. No reaching into another module's tables or internals.
- No microservices, Kubernetes, GraphQL, extra event bus or Vector DB/RAG without a measured,
  documented reason (ADR in `docs/adr/`).
- Prefer the simplest thing that satisfies the spec (YAGNI).

### VIII. Test Critical Business and Integration Paths

- Required coverage per change type:
  - API: validation + authorization + happy path + failure path (Supertest).
  - Data access: tenant-scope and cross-tenant negative tests.
  - Webhooks/queues: signature, idempotency, duplicate, retry and failed-job tests.
  - Providers: contract tests on normalized events and send results.
  - AI policy: grounded-answer, missing-knowledge and handoff tests.
  - UI: loading, empty, error and disabled states; critical journeys in Playwright.
- A bug fix starts with a failing test that reproduces it.

### IX. Accessibility, RTL and Localization Are Product Requirements

- Arabic (RTL) and English (LTR) are first-class: real logical layout (`start`/`end`), not mirrored
  hacks. All user-facing copy is translatable.
- Keyboard navigation, visible focus, labels, sufficient contrast and reduced-motion support are
  required. Status is never conveyed by color alone.
- UI uses design tokens (color, radius, spacing, type) — no ad-hoc hex values or radii.

### X. Observability and Cost Visibility Are First-Class

- Structured logs (Pino) with request/tenant correlation IDs; errors reported to Sentry.
- Usage events (inbound/outbound messages, AI requests, tokens, cost estimate, leads) are recorded
  per tenant from day one; plan limits are enforced and never "unlimited AI".
- Queue backlog, failed jobs and channel health are monitored and visible.

## Technology & Architecture Constraints

- **Monorepo** (pnpm workspaces + Turborepo): `apps/api` (NestJS), `apps/web` (React + Vite),
  `packages/contracts` (shared types). See `docs/adr/`.
- **Backend:** NestJS + TypeScript, REST + OpenAPI, PostgreSQL + Prisma, Redis + BullMQ, Pino, Sentry.
- **Frontend:** React + TypeScript + Vite SPA, Tailwind CSS + shadcn/ui, design tokens from
  `docs/brand/design-tokens.md`.
- **Quality tooling:** TypeScript strict, oxlint (type-aware), Prettier, Vitest, Supertest, Playwright,
  Conventional Commits.
- Introducing a new runtime dependency category (framework, datastore, queue, AI vendor) requires an ADR.
- Destructive migrations never run in production without a verified backup and rollback plan.

## Development Workflow & Quality Gates

- **Spec-Driven:** `constitution → specify → clarify → plan → tasks → analyze → implement → converge`.
  No feature code without an approved spec and plan under `specs/NNN-*`.
- **Definition of Ready:** problem, user stories, testable acceptance criteria, dependencies, tenant
  scope/data ownership, error cases, security/privacy impact and UX states are documented.
- **Definition of Done:** code matches spec and constitution; relevant tests pass; authorization and
  tenant isolation tested; UI states present; no secrets in logs; monitoring where needed; API docs
  and `@repix/contracts` updated; `converge` records what is done and what remains.
- **Task sizing:** each task has a verifiable outcome; API tasks include validation + authorization +
  tests; webhook tasks include signature + idempotency + retry tests; UI tasks include all states.
- **CI gate:** format, lint, typecheck, unit + e2e tests and build MUST pass before merge to `main`.

## Governance

- This constitution supersedes other practices and guides. Where an agent rule file (`AGENTS.md`)
  conflicts with it, the constitution wins.
- Amendments are made via `/speckit-constitution` in a dedicated PR that states the rationale and
  any migration impact on existing specs.
- Versioning follows SemVer: MAJOR for removed/redefined principles, MINOR for new principles or
  materially expanded guidance, PATCH for clarifications.
- Every PR review verifies compliance (see `.github/pull_request_template.md`); deviations require
  an explicit, documented justification in the plan's complexity tracking.

**Version**: 1.0.0 | **Ratified**: 2026-10-31 | **Last Amended**: 2026-10-31
