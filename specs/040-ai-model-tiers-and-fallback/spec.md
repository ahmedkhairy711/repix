# Feature Specification: AI Model Tiers, Managed Profiles, and Automatic Failover

**Feature Branch**: `feat/040-ai-model-tiers-and-fallback`
**Created**: 2026-11-22
**Status**: Active
**Related Specs**: `014-ai-provider-core`, `039-hybrid-solver-and-open-source-ai`

## Problem Statement

1. **Technical friction in Managed mode**: Business owners choosing **Repix Managed** should not need to decipher raw provider/model identifiers (e.g., `Open-Source / Custom (Groq, Ollama, vLLM)` or `openai/gpt-oss-120b`), nor should they be able to accidentally pick a managed provider whose platform API key is not configured on the server.
2. **Free-tier rate-limit resilience**: Free open-source inference endpoints (such as Groq free tier) enforce per-minute RPM/TPM limits. Without automatic failover in `Repix Managed` mode, transient `429 Rate Limited`, timeout, or upstream 5xx responses surface directly to end users.
3. **Subscription-ready model governance**: As Repix introduces paid plans (`Free/Starter`, `Growth`, `Business`), model access must map cleanly to product tiers (`free`, `standard`, `pro`) without requiring schema migrations or breaking existing workspace configurations when underlying providers/models change.

## Functional Requirements

- **FR-1 (Model Tiers & Managed Profiles Contract)**:
  - Add `AiModelTier` (`free | standard | pro`) metadata to every `AiModelCatalogEntryDto`.
  - Add `AiManagedProfileId` (`free_fast | free_ultra_fast | pro_balanced | pro_reasoning`) and `AiManagedProfileDto` to `@repix/contracts`.
  - Include `managedProfiles: AiManagedProfileDto[]` in `GET /api/v1/workspaces/:workspaceId/ai/catalog`, where each profile's `available` flag is dynamically computed on the backend from currently configured platform credentials.
- **FR-2 (Automatic Managed Failover Chain)**:
  - Support optional `AI_FALLBACK_PROVIDER` and `AI_FALLBACK_MODEL` environment variables in `apps/api`.
  - In `AiConfigMode.Managed`, when `generate()` or `stream()` (before emitting any text/tool delta) fails with a retryable provider error (`rate_limited`, `timeout`, `provider_error`), automatically attempt the next unique configured fallback candidate:
    1. Same-provider fast open-source fallback (`openai/gpt-oss-120b` → `openai/gpt-oss-20b` when on Groq/OpenAI-compatible).
    2. Explicit `AI_FALLBACK_PROVIDER` + `AI_FALLBACK_MODEL` (if configured).
    3. Any other configured managed platform provider (`gemini`, `openai`, `anthropic`).
  - **Strict boundaries**:
    - NEVER fail over when `mode === AiConfigMode.ByoKey`.
    - NEVER fail over on `quota_exceeded`, `auth_error` (unless explicitly different provider? — keep auth_error non-retryable on same key, retryable only when switching to a different configured provider), or `invalid_request`.
    - NEVER fail over mid-stream after tokens or tool calls have already been emitted to the caller.
    - Record usage telemetry under the provider/model that actually executed and succeeded (or the final error if all candidates fail).
- **FR-3 (Human-Friendly Managed Profile Cards in `/app/settings/ai`)**:
  - In **Repix Managed** mode, display 1-click **AI Profile Cards** (Arabic & English) showing clear speed/quality descriptions, tier badges (`Free / $0`, `Growth`, `Business`), and live availability status.
  - Unavailable profiles (whose platform keys are not yet configured) render clearly as disabled with a plan/availability badge so users never save a broken managed configuration.
  - Retain full Provider/Model/BaseURL/API-Key controls in **Bring Your Own Key (BYO-Key)** mode.

## Non-Functional & Security Requirements

- **Zero DB migrations required**: Existing `TenantAiConfig` (`mode`, `provider`, `model`, `baseUrl`) continues storing concrete values while managed profiles map deterministically to `(provider, model)` pairs.
- **No secrets leaked**: `GET /catalog` exposes only boolean `available` flags — never API keys, hints, or internal URLs.
- **Tenant isolation & RBAC**: Existing workspace membership + Owner/Admin write guards remain unchanged.
