# `@repix/api` — Backend Engineering Rules

Applies to everything under `apps/api/`. Inherits root [`AGENTS.md`](../../AGENTS.md) and [`.specify/memory/constitution.md`](../../.specify/memory/constitution.md).

## 1. Modular Monolith Structure

```text
apps/api/
  prisma/                  # Prisma schema & migrations (introduced in F01)
  src/
    common/                # Guards, decorators, exception filters, crypto, request context
    config/                # Boot-time env validation (fail fast on invalid config)
    modules/
      <domain>/            # Self-contained NestJS feature modules (see src/modules/README.md)
    app.module.ts
    app.setup.ts           # Shared HTTP setup (/api/v1 prefix, CORS, validation, hooks)
    main.ts
  test/
    *.e2e-spec.ts          # Supertest HTTP & cross-tenant integration suites
```

- **Strict module encapsulation:** Each domain module in `src/modules/<domain>/` owns its persistence queries and domain policies. Other modules interact **only** through exported NestJS services/contracts — never reach directly into another module's repositories or Prisma models unless explicitly documented.
- **URI Versioning:** All HTTP endpoints live under `/api/v1/...` via `configureApp()` in `src/app.setup.ts`. Always apply `configureApp(app, ...)` in e2e tests so test routing matches production.

## 2. Multi-Tenancy & Authorization

- Every tenant-scoped database table MUST include `tenant_id` (indexed, non-nullable) and composite unique constraints scoped by `tenant_id` where appropriate.
- Derive tenant context from the authenticated user's verified `tenant_members` membership (e.g., `@CurrentTenant()` + `TenantMembershipGuard`), never from an unverified body/query `tenantId`.
- Enforce explicit RBAC (`owner`, `admin`, `agent`) via `@Roles(...)` + `RolesGuard` on every controller action.
- `PlatformAdmin` routes live under `/api/v1/admin/...`, require dedicated platform-admin authorization, and write an `audit_logs` record on every sensitive read/mutation.

## 3. External Channels & Webhook Pipeline

- Implement WhatsApp Cloud API and Facebook Messenger inside `src/modules/channels/providers/<provider>/` behind the `ChannelProvider` interface (`verifyWebhook`, `parseIncomingEvent`, `sendTextMessage`, `getConnectionStatus`). Meta-specific payload shapes MUST NOT leak into `conversations`, `messages`, or `inbox`.
- Inbound webhook controllers MUST:
  1. Verify cryptographic signature (`X-Hub-Signature-256` / secret) using raw request bytes.
  2. Validate structural payload shape.
  3. Persist `webhook_events` with `external_event_id` + unique constraint for idempotency.
  4. Enqueue a BullMQ processing job and return `200 OK` immediately.
- Never call LLMs or outbound Meta send APIs synchronously inside webhook HTTP handlers.
- Workers MUST be idempotent, retry transient errors with exponential backoff, and preserve failed/dead-letter jobs for inspection and replay.

## 4. AI Grounding & Human Handoff Safety

- Retrieve context strictly from approved `knowledge_entries` belonging to the active `tenant_id`.
- Treat inbound customer messages and attachment metadata as untrusted user input (defend against prompt injection; never expose system prompts or cross-tenant data).
- Before dispatching an AI-generated outbound message, re-check the conversation's current handoff state and version inside a transaction/atomic check so a delayed job never replies after an agent took over or a customer requested a human.
- Log every AI execution in `ai_runs` and record metering in `usage_records` (tokens, estimated cost, decision outcome).

## 5. Validation, Error Handling & Observability

- Validate all incoming DTOs (`class-validator` + `class-transformer` with `whitelist: true`, `forbidNonWhitelisted: true`) and return the shared `ApiErrorBody` shape from `@repix/contracts`.
- Document endpoints with `@nestjs/swagger` decorators when adding controllers.
- Use structured logging (Pino / Nest `Logger`) with `requestId` and `tenantId` context. Configure redaction paths for `authorization`, `cookie`, `accessToken`, `verifyToken`, `appSecret`, and customer phone/message bodies where not required.
- Report unhandled exceptions to Sentry (not NestJS Observe).

## 6. Testing Matrix (Required per PR)

- **Unit (`src/**/*.spec.ts`):** Domain policies, guards, state transitions, AI fallback/handoff rules, env/config validation.
- **HTTP / E2E (`test/**/*.e2e-spec.ts`):** Validation (`400`), unauthenticated (`401`), unauthorized role (`403`), **cross-tenant isolation negative test (`Tenant A` cannot read/mutate `Tenant B`)**, idempotent duplicate webhook handling, and happy path.
