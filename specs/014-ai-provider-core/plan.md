# Implementation Plan: AI Provider Core & Workspace AI Settings

**Branch**: `014-ai-provider-core` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

## Summary

Introduce an encapsulated `ai` domain module in `@repix/api` providing a vendor-agnostic `AiProviderPort` backed by Vercel AI SDK adapters for Google Gemini, OpenAI, and Anthropic (`ADR-0003`). Add `tenant_ai_configs` (Repix-managed default or `SecretBox`-encrypted BYO-LLM-Key with optimistic concurrency and audit logging) and `ai_usage_events` (append-only FinOps metering with hard monthly token quotas and integer micro-USD cost estimation). Add an offline-deterministic + live-optional Arabic/English tool-calling evaluation harness, and build the `/app/settings/ai` workspace settings UI in `@repix/web` with full RTL/LTR support and read-only Agent visibility. See [research.md](./research.md), [data-model.md](./data-model.md), and [contracts/http-api.md](./contracts/http-api.md).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node 24

**Primary Dependencies**: NestJS 12, Prisma 7, class-validator, `ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic` (API, per `ADR-0003`); React 19, Vite 8, Tailwind v4, existing `components/ui` (Web).

**Storage**: PostgreSQL 17 — two new tables (`tenant_ai_configs`, `ai_usage_events`) and four new enums (`ai_provider_id`, `ai_config_mode`, `ai_feature_source`, `ai_usage_outcome`) with check constraints and tenant-scoped indexes.

**Testing**: Vitest unit tests (provider error normalization, cost calculator, quota policy, config validation, deterministic 16-scenario Arabic/English eval suite), Supertest e2e (`apps/api/test/ai-provider.e2e-spec.ts`), Vitest + Testing Library for `apps/web/src/features/ai-settings/`.

**Target Platform**: Existing `@repix/api`, `@repix/web`, and `@repix/contracts` monorepo packages.

**Performance Goals**: Config & monthly usage summary reads under 100ms via indexed `(tenant_id, created_at)` aggregation; bounded AI request timeout (default 30s); deterministic eval suite under 5s in CI.

**Constraints**: Tenant-scoped queries everywhere; AAD-bound `SecretBox` encryption for BYO-Key; zero secret/prompt leakage in logs or HTTP responses; Arabic RTL and English LTR; no `@ai-sdk/*` imports outside `apps/api/src/modules/ai/`.

**Scale/Scope**: 3 AI providers, 6 curated models, per-tenant monthly quotas up to 5M tokens (managed) / 50M tokens (BYO-Key), 16 Arabic/English evaluation scenarios.

## Constitution Check

- **I. Tenant Isolation**: **PASS**. Both `tenant_ai_configs` and `ai_usage_events` carry `tenant_id` (FK to `tenants`), resolved exclusively from `WorkspaceMembershipGuard`. Cross-workspace negative tests cover every route (`catalog`, `config` GET/PATCH, `test-connection`, `usage`).
- **II. Security & Privacy**: **PASS**. BYO-Keys encrypted via `SecretBox` (`AES-256-GCM`) with AAD `tenant:<tenantId>:ai-config` and `CREDENTIALS_ENCRYPTION_KEY` outside PostgreSQL. Raw keys never returned after save and never logged. New env vars validated at boot (fail-fast). Arbitrary custom vendor base URLs explicitly out of scope (zero SSRF surface).
- **III. Provider Abstraction**: **PASS**. All AI vendors sit behind `AiProviderPort` inside `apps/api/src/modules/ai/providers/`. No vendor SDK types leak to callers.
- **IV. Async Processing**: **N/A** for synchronous settings/config/test endpoints; `AiExecutionService` supports both sync and async streaming callers cleanly.
- **V. Grounded AI**: **PASS**. Every AI execution records provider, model, mode, tokens, estimated cost, latency, and outcome; the Arabic/English eval suite explicitly tests refusal to fabricate missing fields and resistance to prompt injection in data.
- **VI. Human Control**: **PASS**. Switching to Managed permanently clears BYO-Key only on explicit confirmed action; connection tests are Owner/Admin-only and throttled.
- **VII. Modular Monolith**: **PASS**. Single encapsulated `ai/` module owning its tables and exporting `AiExecutionService`. New runtime dependency category approved in `ADR-0003`.
- **VIII. Tests**: **PASS**. Unit tests, contract tests, cross-tenant e2e tests, Agent RBAC negative tests, quota enforcement tests, secret-redaction assertions, and UI state tests are all scheduled in `tasks.md`.
- **IX. Accessibility & RTL**: **PASS**. Logical RTL/LTR layout, keyboard-accessible controls, Repix design tokens only, quota and connection statuses conveyed in words (not color alone).
- **X. Observability**: **PASS**. Structured Pino logs with redaction, `AiUsageEvent` metering from day one, hard monthly quota enforcement (never "unlimited AI").

Post-design re-check: no violations; complexity tracking not required.

## Project Structure

### Documentation (this feature)

```text
specs/014-ai-provider-core/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── checklists/requirements.md
└── tasks.md
```

### Source Code

```text
packages/contracts/src/
├── ai.ts                                           # enums, AI_MODEL_CATALOG, DTOs, limits, cost helper
├── auth.ts                                         # AI error codes in AuthErrorCode
└── index.ts                                        # export ai.ts

apps/api/
├── prisma/schema.prisma                            # 4 enums + TenantAiConfig + AiUsageEvent
├── prisma/migrations/<ts>_add_ai_provider_core/    # tables, enums, check constraints, indexes
├── src/config/env.validation.ts (+ .spec.ts)       # AI_* env vars validation
├── src/common/logging/pino-config.ts               # redact apiKey / x-api-key fields
├── src/modules/audit/audit.service.ts              # 4 new ai_config.* AuditAction entries
├── src/modules/ai/
│   ├── ai.module.ts                                # registers services, exports AiExecutionService
│   ├── ai-provider.port.ts                         # vendor-agnostic port, types, normalized error class
│   ├── ai-cost.util.ts (+ .spec.ts)                # integer micro-USD cost calculation
│   ├── ai-error-normalizer.ts (+ .spec.ts)         # maps vendor/timeout errors to AiUsageOutcome
│   ├── providers/
│   │   ├── vercel-ai.adapter.ts (+ .spec.ts)       # Gemini, OpenAI, Anthropic adapter via Vercel AI SDK
│   │   ├── mock-ai.adapter.ts                      # deterministic test adapter
│   │   └── ai-provider.factory.ts                  # resolves adapter with per-call key
│   ├── ai-config.service.ts                        # CRUD, SecretBox encryption, version CAS, audit
│   ├── ai-usage.service.ts                         # record usage event, UTC month summary, quota check
│   ├── ai-execution.service.ts (+ .spec.ts)        # unified generate(), stream(), testConnection()
│   ├── ai-settings.controller.ts                   # /ai/catalog, /ai/config, /test-connection, /ai/usage
│   ├── dto/ai-settings.dto.ts                      # class-validator DTOs
│   └── eval/
│       ├── tool-calling-eval.fixtures.ts           # 16 Arabic (Egyptian + MSA) & English scenarios
│       ├── tool-calling-eval.runner.ts             # scoring engine
│       └── tool-calling-eval.spec.ts               # deterministic CI test (< 5s, zero cost)
├── src/scripts/ai-eval.ts                          # opt-in live vendor eval script (`pnpm ai:eval`)
├── src/app.module.ts                               # import AiModule
└── test/ai-provider.e2e-spec.ts                    # full Supertest e2e suite (RBAC, cross-tenant, quota, crypto)

apps/web/src/
├── features/ai-settings/
│   ├── ai-settings-api.ts                          # typed API client
│   ├── ai-settings-page.tsx (+ .test.tsx)          # mode switcher, provider/model, BYO-Key, test button, usage card
│   └── ai-usage-card.tsx                           # monthly usage bar, breakdown, textual status badge
├── app/router.tsx                                  # /app/settings/ai route
├── features/workspace/workspace-shell-page.tsx     # AI Settings nav item
└── lib/i18n/messages.ts                            # Arabic & English copy
```

## Complexity Tracking

None.
