# Tasks: AI Provider Core & Workspace AI Settings (`014-ai-provider-core`)

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [data-model.md](./data-model.md), [contracts/http-api.md](./contracts/http-api.md), [research.md](./research.md)

**Format**: `- [ ] T### [P?] [Story?] Description with exact file path` — `[P]` tasks touch different files and have no unfinished dependency.

---

## Phase 1: Setup

- [x] T001 Install `ai`, `@ai-sdk/google`, `@ai-sdk/openai`, and `@ai-sdk/anthropic` in `apps/api/package.json` (per `ADR-0003`) and add `"ai:eval"` script entry
- [x] T002 [P] Extend `apps/api/src/config/env.validation.ts` and `apps/api/src/config/env.validation.spec.ts` with `AI_GEMINI_API_KEY`, `AI_OPENAI_API_KEY`, `AI_ANTHROPIC_API_KEY`, `AI_DEFAULT_PROVIDER` (default `'gemini'`), `AI_DEFAULT_MODEL` (default `'gemini-2.5-flash'`), and `AI_REQUEST_TIMEOUT_MS` (default `30000`, integer `5000..120000`); update `apps/api/.env.example`
- [x] T003 [P] Verify and extend redaction paths in `apps/api/src/common/logging/pino-config.ts` so `apiKey`, `req.body.apiKey`, `x-api-key`, and `authorization` are always redacted in structured logs

---

## Phase 2: Foundational (Blocks All User Stories)

- [x] T004 Create `packages/contracts/src/ai.ts`: define `AiProviderId` (`'gemini' | 'openai' | 'anthropic'`), `AiConfigMode` (`'managed' | 'byo_key'`), `AiFeatureSource` (`'copilot' | 'messaging' | 'connection_test' | 'eval'`), `AiUsageOutcome`, `AiQuotaStatus`, `AI_MODEL_CATALOG` (6 vetted models with pricing rates), limits (`AI_DEFAULT_MONTHLY_TOKEN_LIMIT = 500_000`, `AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT = 5_000_000`, `AI_BYO_MAX_MONTHLY_TOKEN_LIMIT = 50_000_000`, `AI_API_KEY_MIN_LENGTH = 10`, `AI_API_KEY_MAX_LENGTH = 512`), `findAiModel()`, and all HTTP DTO interfaces per `contracts/http-api.md`; export from `packages/contracts/src/index.ts`
- [x] T005 [P] Add AI error codes (`AI_CONFIG_VERSION_CONFLICT`, `AI_MODEL_PROVIDER_MISMATCH`, `AI_API_KEY_REQUIRED`, `AI_QUOTA_EXCEEDED`, `AI_PROVIDER_NOT_CONFIGURED`) to `AuthErrorCode` in `packages/contracts/src/auth.ts`
- [x] T006 Add `AiProviderId`, `AiConfigMode`, `AiFeatureSource`, `AiUsageOutcome` enums and `TenantAiConfig` + `AiUsageEvent` models to `apps/api/prisma/schema.prisma`, plus migration SQL with check constraints (`monthly_token_limit > 0`, `byo_key` key consistency, non-negative usage metrics) and indexes `(tenant_id, created_at)` and `(tenant_id, feature_source, created_at)`; run `prisma:generate`
- [x] T007 [P] Add `ai_config.updated`, `ai_config.key_rotated`, `ai_config.key_removed`, and `ai_config.connection_tested` to `AuditAction` in `apps/api/src/modules/audit/audit.service.ts`
- [x] T008 [P] Write failing unit tests, then implement `apps/api/src/modules/ai/ai-cost.util.ts` (integer micro-USD calculation `1 USD = 1_000_000 microUsd` from `AI_MODEL_CATALOG`) and `apps/api/src/modules/ai/ai-error-normalizer.ts` (maps HTTP 401/403, 429, AbortError/timeout, bad request, and unknown errors to `AiUsageOutcome` without leaking secrets)
- [x] T009 Create `apps/api/src/modules/ai/ai-provider.port.ts` defining `AiProviderPort`, `AiGenerateRequest`, `AiGenerateResult`, `AiStreamEvent`, `AiToolDefinition`, `AiToolCall`, `AiExecutionError`, and DI injection token `AI_PROVIDER_FACTORY`

---

## Phase 3: User Story 3 — Unified Multi-Provider Generation, Streaming & Tool Calling (P1)

**Goal**: Provide the vendor-agnostic execution spine (`VercelAiAdapter`, `MockAiAdapter`, `AiProviderFactory`) so all downstream stories and features can invoke Gemini, OpenAI, and Anthropic identically.
**Independent Test**: Unit & contract tests confirm identical normalized output (text, tool calls, streaming deltas, token usage, normalized errors) across Gemini, OpenAI, and Anthropic adapters and zero secret leakage.

- [x] T010 [P] [US3] Implement `apps/api/src/modules/ai/providers/mock-ai.adapter.ts` (deterministic test adapter supporting queued responses, tool calls, streaming chunks, latency simulation, and forced error outcomes)
- [x] T011 [P] [US3] Write failing unit tests in `apps/api/src/modules/ai/providers/vercel-ai.adapter.spec.ts`, then implement `apps/api/src/modules/ai/providers/vercel-ai.adapter.ts` (wraps `generateText` and `streamText` with `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`, per-call `apiKey`, `AbortSignal.timeout`, and normalized error mapping)
- [x] T012 [US3] Implement `apps/api/src/modules/ai/providers/ai-provider.factory.ts` resolving `VercelAiAdapter` (or injected `MockAiAdapter` in test mode) for a given `(provider, apiKey)`

---

## Phase 4: User Story 1 & User Story 2 — Workspace AI Configuration, Metering, Quotas & Settings UI (P1) 🎯 MVP

**Goal**: Owners and Admins configure Managed or encrypted BYO-Key AI settings, test connections, and view monthly usage/cost; hard monthly token quotas block execution at 100%; Agents get safe read-only visibility.
**Independent Test**: Supertest e2e suite verifies default managed config, BYO-Key encryption & masking, model/provider validation, key rotation & removal on switch to managed, connection test (pass/fail + throttle), monthly quota block prior to vendor call, Agent 403 on writes + masked read-only view, and cross-tenant 403/isolation on every route.

- [x] T013 [US1] Implement `apps/api/src/modules/ai/ai-config.service.ts`: `getCatalog()`, `getEffectiveConfig(tenantId, role)` (masks `hasApiKey: false` and `apiKeyHint: null` for `agent`), `resolveCredentialsForExecution(tenantId)` (decrypts BYO-Key with `SecretBox` AAD `tenant:<tenantId>:ai-config` or reads managed env key), and `updateConfig(tenantId, actorUserId, input)` (model/provider check, key requirement checks, limit bounds, compare-and-set `expectedVersion`, permanent clear on switch to `managed`, and transactional audit logging)
- [x] T014 [US2] Implement `apps/api/src/modules/ai/ai-usage.service.ts`: `recordEvent()`, `getCurrentMonthTotalTokens(tenantId)`, `assertWithinMonthlyQuota(tenantId)` (throws `AiExecutionError('quota_exceeded')` when `totalTokens >= monthlyTokenLimit`), and `getMonthlySummary(tenantId, month?)` (UTC calendar-month aggregation with `ok` / `warning` >= 80% / `exceeded` >= 100% status and per-source breakdown)
- [x] T015 [US3] Write failing unit tests in `apps/api/src/modules/ai/ai-execution.service.spec.ts`, then implement `apps/api/src/modules/ai/ai-execution.service.ts`: `generate()`, `stream()`, and `testConnection()` (checks quota before non-test execution, records `AiUsageEvent` on both success and failure, records `ai_config.connection_tested` audit on tests, never logs raw keys or prompt PII)
- [x] T016 [US1] Implement `apps/api/src/modules/ai/dto/ai-settings.dto.ts` and `apps/api/src/modules/ai/ai-settings.controller.ts` with `SessionAuthGuard`, `WorkspaceMembershipGuard`, `WorkspaceRoleGuard`, `@Throttle({ default: { ttl: 60_000, limit: 10 } })` on `POST /ai/config/test-connection`, and OpenAPI decorators per `contracts/http-api.md`
- [x] T017 [US1] Create `apps/api/src/modules/ai/ai.module.ts` (exporting `AiExecutionService`, `AiConfigService`, `AiUsageService`) and register `AiModule` in `apps/api/src/app.module.ts`
- [x] T018 [US1] [US2] Write comprehensive Supertest e2e suite in `apps/api/test/ai-provider.e2e-spec.ts` covering: default managed config, BYO-Key save + DB ciphertext check + masked last-4 hint, model-only update preserving key, provider change requiring new key, switch to managed clearing key, stale `expectedVersion` (`409`), model/provider mismatch (`400`), `test-connection` (saved & draft, pass & `auth_error`, rate limit `429`), monthly usage summary (`ok`/`warning`/`exceeded`), quota block preventing provider call at 100%, Agent read-only + `403` on writes/test, cross-tenant negative tests on every route, and audit log rows
- [x] T019 [P] [US1] Create `apps/web/src/features/ai-settings/ai-settings-api.ts` typed against `@repix/contracts` (`getAiCatalog`, `getAiConfig`, `updateAiConfig`, `testAiConnection`, `getAiUsage`)
- [x] T020 [P] [US2] Create `apps/web/src/features/ai-settings/ai-usage-card.tsx` showing current UTC-month token progress bar, exact token & USD figures, textual status badge (`ok` / `warning` / `exceeded` — words, not color alone), and per-source breakdown
- [x] T021 [US1] [US2] Build `apps/web/src/features/ai-settings/ai-settings-page.tsx` with Managed vs BYO-Key mode selector, provider & filtered model selectors, masked API key display + Rotate Key + `ConfirmDialog` when switching back to Managed (clearing key), monthly token limit input, "Test Connection" button with live latency/status feedback, version conflict reload banner, loading/empty/error/disabled/read-only Agent states; wire `/app/settings/ai` in `apps/web/src/app/router.tsx` and sidebar nav in `apps/web/src/features/workspace/workspace-shell-page.tsx`
- [x] T022 [P] [US1] [US2] Add full Arabic (RTL) and English (LTR) copy for AI Settings, quota statuses, and error codes to `apps/web/src/lib/i18n/messages.ts`
- [x] T023 [US1] [US2] Write `apps/web/src/features/ai-settings/ai-settings-page.test.tsx` testing Managed/BYO-Key flows, masked key hint, Test Connection pass/fail feedback, ConfirmDialog on switch to Managed, quota `warning`/`exceeded` textual badges, Agent read-only mode without mutation controls, and error/loading states

---

## Phase 5: User Story 4 — Arabic & English Tool-Calling Quality Verification (P2)

**Goal**: Provide a repeatable 16-scenario Arabic (Egyptian + MSA) and English tool-calling evaluation suite runnable deterministically in CI and optionally against live provider keys.
**Independent Test**: `tool-calling-eval.spec.ts` runs all 16 scenarios offline in `< 5s` and verifies scoring across tool selection, argument extraction, missing-field clarification, and prompt-injection resistance.

- [x] T024 [P] [US4] Create `apps/api/src/modules/ai/eval/tool-calling-eval.fixtures.ts` with 16 realistic CRM/support scenarios in Egyptian Arabic, Modern Standard Arabic, and English (6 tool selection + arg extraction, 5 missing-field clarification, 5 indirect prompt-injection refusal cases)
- [x] T025 [US4] Implement `apps/api/src/modules/ai/eval/tool-calling-eval.runner.ts` and `apps/api/src/modules/ai/eval/tool-calling-eval.spec.ts` (deterministic CI validation via `MockAiAdapter`, completes in `< 5s` at zero cost)
- [x] T026 [P] [US4] Add opt-in CLI script `apps/api/src/scripts/ai-eval.ts` to run the 16-scenario benchmark against a live provider key (`AI_EVAL_PROVIDER`, `AI_EVAL_MODEL`) and print accuracy, latency, and estimated USD cost

---

## Phase 6: Polish & Cross-Cutting Verification

- [x] T027 [P] Update `apps/api/src/modules/README.md` with the implemented `ai/` module (`014-ai-provider-core`)
- [x] T028 Run full verification gate: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && DATABASE_URL=postgresql://repix:repix@localhost:5433/repix_test?schema=public pnpm test:e2e && pnpm build`

---

## Dependencies & Execution Order

- **Phase 1 (T001–T003)** → **Phase 2 (T004–T009)** → **Phase 3 (T010–T012)** → **Phase 4 (T013–T023)** → **Phase 5 (T024–T026)** → **Phase 6 (T027–T028)**.
- Parallel opportunities:
  - Phase 1: T002 and T003 alongside T001.
  - Phase 2: T005, T007, T008 alongside T004/T006.
  - Phase 3: T010 and T011 in parallel, then T012.
  - Phase 4: Backend (T013–T018) and Web foundation (T019, T020, T022) can proceed in parallel once T004/T005 are complete.
  - Phase 5: T024 and T026 alongside Phase 4 UI work.
