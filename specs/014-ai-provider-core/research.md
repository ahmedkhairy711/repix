# Research: AI Provider Core & Workspace AI Settings (`014-ai-provider-core`)

**Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md) | **ADR**: [ADR-0003](../../docs/adr/0003-ai-provider-abstraction-and-sdk.md)

## Decision 1: Multi-Provider SDK Strategy

- **Decision**: Use the **Vercel AI SDK** (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`) encapsulated exclusively inside `apps/api/src/modules/ai/providers/`, behind our own `AiProviderPort` interface.
- **Rationale**:
  - Eliminates divergent streaming and tool-calling wire parsing across Gemini, OpenAI, and Anthropic while preserving zero vendor lock-in for callers (`017-copilot-runtime-sse` and future WhatsApp AI).
  - Supports per-call provider instantiation (`createGoogleGenerativeAI({ apiKey })`, `createOpenAI({ apiKey })`, `createAnthropic({ apiKey })`), which is ideal for per-tenant BYO-Key execution without mutating global environment variables.
  - Supports deterministic mock providers in Vitest/Supertest CI runs at zero external cost.
- **Alternatives considered**:
  - Hand-rolled `fetch` clients for all three vendors: high maintenance burden for SSE chunk parsing and tool-call argument streaming.
  - Official per-vendor SDKs directly without a shared normalizer: forces three separate streaming/tool-call adapters for identical capabilities.

## Decision 2: BYO-Key Storage & Context-Bound Encryption

- **Decision**: Reuse Repix's existing `SecretBox` (`apps/api/src/common/crypto/secret-box.ts`, AES-256-GCM with `CREDENTIALS_ENCRYPTION_KEY`) using tenant-bound AAD context `tenant:<tenantId>:ai-config`, and store only the last 4 characters as `apiKeyHint`.
- **Rationale**:
  - Matches `006-channel-provider-contracts` and Constitution §II (no new secret-management infrastructure).
  - AAD binding guarantees an encrypted ciphertext copied into another tenant's row cannot be decrypted under that tenant's context.
  - When a tenant switches from `byo_key` to `managed`, both `encryptedApiKey` and `apiKeyHint` are nulled in the database inside the same transaction as the audit entry.
- **Alternatives considered**:
  - External KMS / Vault: premature complexity for Pilot (Constitution §VII).

## Decision 3: Cost Representation & Monthly Usage Aggregation

- **Decision**: Store `estimatedCostMicroUsd` as a non-negative integer (`1 USD = 1,000,000 micro-USD`) in `ai_usage_events`, and aggregate current UTC calendar-month totals using an indexed PostgreSQL `SUM`/`COUNT`/`GROUP BY` query on `(tenant_id, created_at)`.
- **Rationale**:
  - Integer micro-USD eliminates floating-point rounding drift across thousands of small LLM calls (e.g., \$0.00012 = `120` micro-USD) while remaining simple to format to USD strings in contracts and UI.
  - UTC calendar-month queries over an indexed `(tenant_id, created_at)` table stay sub-10ms for Pilot/Growth scale without introducing a separate materialized counter table that can drift out of sync.
- **Alternatives considered**:
  - `DOUBLE PRECISION` / JS float columns: accumulates rounding errors.
  - Separate Redis monthly counters: risks desynchronization on Redis restarts.

## Decision 4: Quota Enforcement Semantics

- **Decision**: Enforce hard quota checks (`SUM(total_tokens) >= monthly_token_limit`) before dispatching any non-test AI execution. Connection tests (`featureSource = 'connection_test'`) bypass the monthly token quota so Owners/Admins can still diagnose or rotate credentials, but are protected by a dedicated NestJS `@Throttle` limit (10 requests/minute per workspace).
- **Rationale**:
  - Satisfies Constitution §X ("plan limits are enforced and never unlimited AI") while preserving operational recoverability when a workspace needs to verify credentials.
- **Alternatives considered**:
  - Blocking connection tests at 100% quota: prevents Admins from testing a newly rotated BYO-Key when troubleshooting.

## Decision 5: Curated Model Catalog & Cost Table

- **Decision**: Maintain a strongly typed, read-only `AI_MODEL_CATALOG` in `packages/contracts/src/ai.ts` containing vetted tool-calling models for `gemini` (`gemini-2.5-flash` as managed default, `gemini-2.5-pro`), `openai` (`gpt-4.1-mini`, `gpt-4.1`), and `anthropic` (`claude-sonnet-4-5`, `claude-haiku-4-5`), with reference input/output USD per million tokens.
- **Rationale**:
  - Prevents typos, unsupported legacy models, and SSRF via arbitrary custom endpoints (out of scope in MVP).
  - Shares exact model metadata and pricing constants cleanly across `@repix/api` and `@repix/web`.
- **Alternatives considered**:
  - Arbitrary free-text model IDs: high failure rate and impossible to compute reliable estimated costs.

## Decision 6: Environment Configuration

- **Decision**: Extend `apps/api/src/config/env.validation.ts` with optional managed vendor keys (`AI_GEMINI_API_KEY`, `AI_OPENAI_API_KEY`, `AI_ANTHROPIC_API_KEY`), `AI_DEFAULT_PROVIDER` (default `'gemini'`), `AI_DEFAULT_MODEL` (default `'gemini-2.5-flash'`), and `AI_REQUEST_TIMEOUT_MS` (default `30000`, bounds `5000..120000`). Empty vendor keys are allowed in development/test (returning `provider_not_configured` if called without a mock).
- **Rationale**:
  - Preserves fast local development and CI tests (which never call real LLM APIs) while failing fast on invalid provider/model/timeout configuration at boot (Constitution §II).
