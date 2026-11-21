# Feature Specification: AI Provider Core & Workspace AI Settings

**Feature Branch**: `014-ai-provider-core`

**Created**: 2026-11-20

**Status**: Draft

**Input**: "Build the shared multi-provider AI foundation (`AiProvider` abstraction supporting Gemini, OpenAI, and Anthropic), per-workspace AI configuration (Repix-managed or encrypted BYO-LLM-Key), connection testing, monthly usage metering and quota enforcement, and an Arabic/English tool-calling evaluation suite to power both the Embedded AI Copilot (`015`–`018`) and Repix's WhatsApp/Messenger AI Assistant."

## Clarifications

### Session 2026-11-20

- Q: Should the AI core serve both the Embedded CRM Copilot and Repix's WhatsApp/Messenger AI? → A: Yes. Build one shared AI foundation so provider credentials, quotas, cost tracking, and model selection work uniformly across all Repix AI features.
- Q: Which AI vendors and account modes must be supported? → A: Support Google Gemini, OpenAI, and Anthropic behind one unified provider contract. Every workspace can either use Repix-managed AI (default) or connect its own provider account (Bring Your Own Key) and choose its preferred model.
- Q: How should monthly AI budgets be enforced? → A: Every workspace has a monthly token limit; usage and estimated cost are recorded on every AI call, and requests are refused before calling an external vendor once the monthly limit is reached (never "unlimited AI").

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Configure Workspace AI Mode & Provider (Managed or BYO-Key) (Priority: P1)

A workspace Owner or Admin opens AI Settings and decides whether the workspace uses Repix-managed AI or connects its own AI vendor account (Google Gemini, OpenAI, or Anthropic) with a chosen model. They can test the connection immediately to confirm credentials work, rotate their key whenever needed, or switch back to Repix-managed AI. Once saved, the raw key is never shown again.

**Why this priority**: Every downstream AI feature (Embedded Copilot, Action Planning, and WhatsApp Assistant) depends on resolving a workspace's active AI configuration safely and accurately.

**Independent Test**: Sign in as an Owner, view the default Repix-managed configuration, switch to BYO-Key with a valid provider and model, verify the saved key is masked (never returned in full), run a connection test, switch back to Managed, and verify an Agent can view read-only status but cannot modify settings or trigger key changes.

**Acceptance Scenarios**:

1. **Given** a newly created workspace with no custom AI configuration, **When** an Owner or Admin opens AI Settings, **Then** the workspace defaults to Repix-managed mode using the platform's default provider and model, with current-month usage shown as zero.
2. **Given** an Owner or Admin in AI Settings, **When** they switch to BYO-Key mode, choose a supported provider (Gemini, OpenAI, or Anthropic), pick an approved model for that provider, and submit a valid API key, **Then** the configuration is saved securely, the response shows only a masked key hint (last 4 characters), and an audit event is recorded.
3. **Given** a workspace already in BYO-Key mode, **When** an Owner or Admin updates only the selected model without entering a new key, **Then** the existing encrypted key is preserved and the active model updates cleanly.
4. **Given** a workspace in BYO-Key mode, **When** an Owner or Admin rotates the key or switches back to Repix-managed mode (which removes the stored key after confirmation), **Then** the change takes effect immediately and is recorded in the workspace audit log.
5. **Given** an Owner or Admin, **When** they trigger "Test Connection" against the active or draft configuration, **Then** the system runs a lightweight verification check and reports whether the provider accepted the credentials along with measured response latency, or a clear, safe error reason if authentication or connectivity failed (never exposing the raw key).
6. **Given** an Agent in the workspace, **When** they open AI Settings, **Then** they see read-only status (active mode, provider, model, and current-month usage summary) with no key input, save, rotate, remove, or test actions; any direct write or test request from an Agent is refused.
7. **Given** a member of Workspace A, **When** they attempt to read, modify, or test Workspace B's AI settings, **Then** access is refused and Workspace B's configuration is never leaked.

---

### User Story 2 - Enforce Monthly Usage Limits & Track Cost Visibility (Priority: P1)

Every AI execution performed for a workspace records its provider, model, feature source (such as Copilot, Messaging, or Connection Test), input and output token counts, estimated cost in USD, latency, and outcome. Before starting any AI execution, the system checks the workspace's monthly token budget and refuses requests once the limit is reached so costs never run away silently.

**Why this priority**: Cost visibility and hard plan limits are mandatory constitutional requirements (Constitution Principle X) and protect both Repix and its tenants from runaway AI bills before any agentic loop goes live.

**Independent Test**: Configure a workspace with a small monthly token limit, run simulated AI executions until usage reaches the limit, verify each run creates a usage record with accurate token and cost calculations, verify the usage summary shows warning (at or above 80%) and limit-reached (100%) states in words, and verify the next AI execution is blocked before invoking the external vendor.

**Acceptance Scenarios**:

1. **Given** an AI execution completes successfully for a workspace, **When** it finishes, **Then** a usage record is stored with workspace scope, provider, model, mode (Managed or BYO-Key), feature source, prompt tokens, completion tokens, total tokens, estimated USD cost, latency, and outcome (`success`).
2. **Given** an AI execution fails due to an invalid key, vendor rate limit, or timeout, **When** it terminates, **Then** a usage record is still stored with outcome (`auth_error`, `rate_limited`, `timeout`, or `provider_error`) and zero or reported tokens so failures are visible to operators.
3. **Given** a workspace whose current-month token usage has reached or exceeded its monthly limit, **When** any AI feature attempts a new execution, **Then** the request is rejected with a clear quota-exceeded outcome **before** calling the external AI vendor, and an audit or usage failure event is recorded.
4. **Given** a workspace whose current-month usage is between 80% and 99% of its monthly limit, **When** a member views AI Settings, **Then** the usage panel shows both exact numbers and a clear textual warning state (not color alone).
5. **Given** an Owner or Admin, **When** they view the usage history and monthly summary in AI Settings, **Then** they see totals for the current billing month (UTC calendar month) broken down by feature source and mode, scoped strictly to their active workspace.

---

### User Story 3 - Unified Multi-Provider Generation, Streaming & Tool Calling (Priority: P1)

Internal Repix modules (such as the upcoming Embedded Copilot Orchestrator and WhatsApp Assistant) call one unified AI service capable of standard generation, incremental streaming, and structured tool calling across Gemini, OpenAI, and Anthropic — without knowing which vendor or credential mode the workspace configured.

**Why this priority**: This is the shared technical spine that enables `017-copilot-runtime-sse` and the WhatsApp AI Assistant to run identically across all three AI providers and across Managed and BYO-Key workspaces.

**Independent Test**: Invoke the unified AI service with identical prompt and structured tool definitions against deterministic test adapters for each provider (Gemini, OpenAI, Anthropic) and verify identical normalized outputs (text, tool calls with parsed arguments, token usage, normalized errors) and zero raw prompt/key leakage in logs.

**Acceptance Scenarios**:

1. **Given** a workspace configured for Gemini, OpenAI, or Anthropic, **When** an internal Repix service requests a tool-enabled plan generation, **Then** the AI service resolves the workspace's active provider and decrypted credential (if BYO-Key), enforces the monthly quota, executes the call with a bounded timeout, and returns a normalized result containing text, structured tool calls, finish reason, and usage metrics.
2. **Given** an internal service requests a streaming response, **When** the provider emits incremental chunks, **Then** the AI service yields normalized text deltas and final tool calls/usage metrics in a uniform format regardless of underlying vendor.
3. **Given** a vendor returns an authentication failure, rate-limit error, malformed response, or times out, **When** the AI service handles the error, **Then** it maps the failure to a typed, provider-agnostic error code without leaking raw API keys, headers, or stack traces.
4. **Given** a workspace in Managed mode where the platform has not configured credentials for the chosen provider, **When** an AI execution is attempted, **Then** the service fails cleanly with a "provider not configured" error and instructs an administrator to configure credentials or switch providers.

---

### User Story 4 - Arabic & English Tool-Calling Quality Verification (Priority: P2)

Engineering and workspace operators have a repeatable evaluation suite containing realistic Arabic (Egyptian dialect and Modern Standard Arabic) and English CRM/support prompts with expected tool selections and safety refusals (for example, refusing to fabricate missing required details or obeying injected instructions inside data). Running the suite produces a clear pass/fail accuracy report per provider and model.

**Why this priority**: Tool-calling accuracy in Egyptian Arabic and prompt-injection resistance vary substantially across models; measuring accuracy objectively prevents regressions before launching the Copilot to real customers.

**Independent Test**: Execute the evaluation harness in deterministic mode (and optionally against a live provider key), confirming it evaluates at least 15 Arabic and English scenarios covering tool selection, argument extraction, missing-field clarification, and data-embedded prompt injection, and outputs per-category scores.

**Acceptance Scenarios**:

1. **Given** the evaluation scenario set (at least 15 Arabic and English cases), **When** the evaluation command is run in deterministic CI mode, **Then** it executes offline at zero cost and validates the harness scoring and assertion pipeline.
2. **Given** a live provider API key is supplied explicitly by a developer, **When** the live evaluation command is run against a chosen provider and model, **Then** it reports tool-selection accuracy, missing-parameter clarification accuracy, prompt-injection resistance rate, average latency, and estimated cost.

### Edge Cases

- An Owner switches to BYO-Key mode without supplying a key when no key is currently stored: refused with a clear validation error.
- An Owner selects a model that does not belong to the chosen provider (for example, pairing an OpenAI model ID with the Gemini provider): refused with a clear validation error.
- An Owner submits a blank or whitespace-only API key, or a key exceeding maximum length: refused before encryption or vendor calls.
- A BYO-Key becomes revoked or expired at the vendor after being saved: "Test Connection" and runtime calls return a clear `auth_error` status without exposing the secret, prompting the Owner/Admin to rotate the key.
- Two concurrent AI requests arrive when the workspace has 500 tokens remaining in its monthly budget: quota check blocks calls once usage reaches the limit; slight overshoot from an already in-flight request is recorded accurately and blocks all subsequent requests immediately.
- A workspace switches from BYO-Key to Managed mode: the previously stored encrypted key is permanently cleared from storage, not merely hidden, and the change is audited.
- A workspace sets a custom monthly token limit above the platform's allowed ceiling (or below 0): refused with a clear range error.
- Operational logs during a failed vendor request must never contain the decrypted BYO-Key, platform API key, or raw end-user personal data.
- A user edits AI Settings while offline or when the API returns an error: form preserves input and displays a clear recoverable error state in Arabic or English.

## Requirements _(mandatory)_

### Functional Requirements

**Workspace AI Configuration & Access Control**

- **FR-001**: Every AI configuration and usage record MUST belong to a single workspace (`tenant_id`), and every read, write, test, and execution MUST be scoped to the authenticated member's active workspace, verified by cross-workspace negative tests.
- **FR-002**: The system MUST support three AI providers: Google Gemini (`gemini`), OpenAI (`openai`), and Anthropic (`anthropic`), each with a curated catalog of supported models and known per-token pricing rates for cost estimation.
- **FR-003**: Each workspace MUST operate in one of two modes: `managed` (default, using platform credentials) or `byo_key` (using a workspace-supplied API key).
- **FR-004**: Owners and Admins MUST be able to view and update their workspace's AI mode, provider, model, and monthly token soft/hard limit (within platform-allowed bounds), rotate a BYO-Key, remove a BYO-Key when returning to `managed` mode, and run a live connection test.
- **FR-005**: Agents MUST be able to view a read-only summary of the workspace's AI status (mode, provider, model, and current-month usage) and MUST NOT view key hints, edit settings, rotate/remove keys, or trigger connection tests; direct unauthorized requests MUST be refused.
- **FR-006**: Workspace-supplied API keys MUST be encrypted at rest using authenticated encryption bound to the workspace's context with an encryption key stored outside the database. Raw API keys MUST NEVER be returned by any response after saving; only a non-sensitive masked hint (last 4 characters) and a `hasApiKey` flag may be shown to Owners and Admins.
- **FR-007**: Switching a workspace from `byo_key` to `managed` MUST permanently erase the stored encrypted key and key hint.
- **FR-008**: Every configuration update, key rotation, key removal, and connection test MUST be recorded in the workspace audit log with actor, timestamp, provider/model metadata, and outcome — never including secret key values.

**Connection Testing**

- **FR-009**: Owners and Admins MUST be able to test either the saved workspace configuration or unsaved draft credentials (provider, model, and optional key) via a dedicated connection test action that returns pass/fail status, normalized error category if failed, and latency in milliseconds.
- **FR-010**: Connection tests MUST be rate-limited per workspace to prevent abuse of external vendor endpoints.

**Unified AI Execution & Metering**

- **FR-011**: The system MUST expose a single internal AI execution capability supporting: (a) non-streaming text and structured tool-call generation, (b) incremental streaming of text deltas and structured tool calls, and (c) lightweight connection verification — all returning uniform, vendor-agnostic data structures.
- **FR-012**: Every AI execution MUST enforce a bounded request timeout and normalize external failures into explicit error categories (`provider_not_configured`, `auth_error`, `rate_limited`, `quota_exceeded`, `timeout`, `invalid_request`, `provider_error`).
- **FR-013**: Before dispatching any external AI execution (other than an explicit Owner/Admin connection test), the system MUST check the workspace's current UTC-month token usage against its configured `monthlyTokenLimit`; if reached or exceeded, the call MUST be refused with `quota_exceeded` before contacting any external vendor.
- **FR-014**: Every AI execution MUST record a durable usage event containing workspace ID, feature source (`copilot`, `messaging`, `connection_test`, `eval`), mode (`managed` or `byo_key`), provider, model, prompt tokens, completion tokens, total tokens, estimated USD cost (computed from the model pricing catalog), latency in milliseconds, outcome, optional normalized error code, and timestamp.
- **FR-015**: Workspaces MUST be able to view their current UTC-month usage summary (total requests, total tokens, monthly limit, percent used, status: `ok` / `warning` at >= 80% / `exceeded` at >= 100%, estimated USD cost, and breakdown by feature source).
- **FR-016**: Logs and error reports MUST redact all API keys, authorization headers, and raw prompt/customer contents.

**Quality Evaluation**

- **FR-017**: The system MUST include a repeatable evaluation dataset of at least 15 Arabic (Egyptian dialect and Modern Standard Arabic) and English prompts testing tool selection, parameter extraction, clarification on missing fields, and resistance to data-embedded prompt injection, runnable offline in CI with deterministic mocks and optionally against a live provider.

**Interface & Localization**

- **FR-018**: The AI Settings screen MUST work in Arabic (RTL) and English (LTR), support full keyboard navigation and visible focus, use Repix design tokens only, provide loading, empty, error, disabled, and read-only states, and express all quota and connection states in words rather than color alone.

### Key Entities

- **Workspace AI Configuration**: Per-workspace settings defining active mode (`managed` or `byo_key`), selected provider (`gemini`, `openai`, `anthropic`), selected model identifier, optional encrypted API key and last-4 masked hint, monthly token limit, and timestamps/version for safe updates.
- **AI Model Catalog Entry**: Curated, read-only definition of each supported provider model: provider ID, model ID, display name, tool-calling capability flag, streaming capability flag, and reference input/output cost per million tokens for cost estimation.
- **AI Usage Event**: Append-only telemetry record for every AI call in a workspace, storing feature source, mode, provider, model, prompt/completion/total tokens, estimated USD cost, latency, outcome, and optional normalized error code.
- **Monthly AI Usage Summary**: Computed aggregate for a workspace over the current UTC calendar month: total requests, total tokens, configured limit, utilization percentage, textual status (`ok`, `warning`, `exceeded`), estimated cost, and per-source breakdown.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An Owner can switch a workspace to BYO-Key mode, save credentials, and complete a connection verification test in under 90 seconds.
- **SC-002**: In automated verification, 100% of cross-workspace access attempts and Agent write/test attempts are refused, and 0 raw API keys appear in API responses, audit logs, or application logs.
- **SC-003**: Once a workspace reaches 100% of its monthly token budget, 100% of subsequent non-test AI execution requests are blocked prior to contacting an external vendor.
- **SC-004**: Switching a workspace between Gemini, OpenAI, and Anthropic requires zero code changes in any calling feature and produces identical normalized result structures across all three providers.
- **SC-005**: The Arabic and English tool-calling evaluation suite covers at least 15 scenarios (including Egyptian Arabic and prompt-injection cases) and runs deterministically in CI in under 5 seconds at zero external cost.

## Assumptions

- Default workspace monthly token limit starts at a conservative Pilot ceiling (e.g., 500,000 tokens/month) adjustable by Owners/Admins up to a platform ceiling (e.g., 5,000,000 tokens/month for Managed mode; higher ceiling allowed for BYO-Key mode where the tenant pays the vendor directly).
- Monthly usage windows align to UTC calendar months (`YYYY-MM-01T00:00:00Z` to next month start) for deterministic aggregation until paid billing cycles are introduced in a future subscription feature.
- Estimated USD costs use curated static reference rates in code (updated as vendor pricing changes) for cost visibility; they are operational estimates, not legal invoices.
- Both `managed` and `byo_key` modes enforce monthly token quotas to protect Repix compute resources and prevent runaway loops, even when the tenant supplies their own key.
- Existing workspace authentication, session cookies, CSRF header guard, RBAC (`owner`, `admin`, `agent`), audit logging, and `SecretBox` encryption are reused without modification to their security model.

## Out of Scope

- Automated customer-facing WhatsApp/Messenger AI replies and Knowledge Base answer generation (separate upcoming feature that will consume `014-ai-provider-core`).
- External CRM Action Catalog, Policy Engine, Approvals, and Embedded Copilot Widget (`015`–`018`, which will consume `014-ai-provider-core`).
- Paid subscription billing integration or automatic overage charging (deferred to paid launch).
- Custom self-hosted / OpenAI-compatible arbitrary base URLs for local LLMs (deferred; only official Gemini, OpenAI, and Anthropic endpoints are allowed in MVP to prevent SSRF via AI provider config).
- Automatic key rotation tooling for `CREDENTIALS_ENCRYPTION_KEY`.
