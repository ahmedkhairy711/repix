# ADR-0003: Multi-Provider AI Abstraction with Managed & BYO-Key Support

- **Status:** Accepted
- **Date:** 2026-11-20
- **Context:** Constitution §V (Grounded AI), §VII (Modular Monolith), §X (Observability & Cost Visibility), and `docs/embedded-copilot/02-decisions-and-contracts.md`

## Context

Repix needs a shared AI execution layer in `apps/api/src/modules/ai/` that powers both:

1. **Embedded AI Copilot & Action Engine** (`014`–`018`), which relies heavily on reliable Arabic/English structured tool calling and live SSE streaming.
2. **Customer-Facing WhatsApp / Messenger Grounded AI** (future F11), which relies on grounded Knowledge Base answers and safe human handoff.

Customers also require the option to either use **Repix-managed AI** (zero setup) or connect **their own AI provider account (BYO-LLM-Key)** across major providers (Google Gemini, OpenAI, Anthropic) to match their corporate vendor agreements, cost controls, and data governance policies.

Introducing an AI runtime dependency category requires an ADR under Repix's Constitution.

## Evaluation

| Criterion                                             | Vercel AI SDK (`ai` + `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`) behind our own `AiProvider` port                 | Hand-rolled HTTP clients for 3 vendor REST APIs                                                        | Single vendor SDK only (e.g., OpenAI only) |
| :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------- | :----------------------------------------- |
| **Multi-provider parity (Gemini, OpenAI, Anthropic)** | **High.** Unified tool calling, JSON schema handling, streaming deltas, and token usage reporting across all three vendors.     | High maintenance burden; each vendor has divergent streaming SSE formats and tool-call payload shapes. | Fails BYO-Key & multi-vendor requirement.  |
| **Vendor isolation / replaceability**                 | **High** when wrapped behind our own `AiProvider` interface in `modules/ai/` — no `@ai-sdk/*` types leak outside `modules/ai/`. | High, at significant engineering cost.                                                                 | Tight coupling.                            |
| **BYO-Key per-request credential scoping**            | **Native.** Provider instances can be created per call with the tenant's decrypted key without global env mutation.             | Native.                                                                                                | Limited to one vendor.                     |
| **Arabic + Structured Tool Calling**                  | Supports latest Gemini, OpenAI, and Anthropic models with native tool definitions and deterministic mock providers for tests.   | Requires custom tool-call normalization per vendor.                                                    | Locked to one model family.                |
| **Runtime footprint & Modular Monolith fit**          | Pure TypeScript npm libraries running inside `@repix/api`; zero new infrastructure services.                                    | Zero deps, high bug risk in SSE/tool parsing.                                                          | Small footprint, fails product goal.       |

## Decision

1. Introduce an encapsulated **`ai` module** (`apps/api/src/modules/ai/`) exposing a vendor-agnostic `AiProvider` interface (`generate()`, `stream()`, `testConnection()`).
2. Implement the three vendor adapters (`gemini`, `openai`, `anthropic`) inside `modules/ai/providers/` using the **Vercel AI SDK** (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`). No `@ai-sdk/*` or `ai` types may be imported outside `apps/api/src/modules/ai/`.
3. Support per-tenant AI configuration (`tenant_ai_configs`) with two modes:
   - **`managed`**: Uses platform-managed provider credentials from validated environment variables (`AI_GEMINI_API_KEY`, `AI_OPENAI_API_KEY`, `AI_ANTHROPIC_API_KEY`) and a curated default model.
   - **`byo_key`**: Uses the tenant's own API key encrypted at rest via Repix's existing `SecretBox` (`AES-256-GCM`) with tenant-bound AAD context (`tenant:<tenantId>:ai-config`).
4. Enforce **FinOps metering & quotas from Day 1** (`ai_usage_events`): record provider, model, prompt/completion tokens, estimated USD cost, latency, and outcome per tenant; enforce monthly token limits before dispatching any vendor call.
5. Provide a deterministic **`MockAiProvider`** for automated unit/e2e CI tests so CI never hits external LLM APIs or incurs cost, plus an opt-in Arabic/English Tool-Calling Eval Harness for live model benchmarking.

## Consequences

- **Positive:** One clean AI core powers both Embedded Copilot and WhatsApp/Messenger AI; tenants can freely bring their own Gemini/OpenAI/Anthropic keys; strict cost visibility and zero vendor lock-in.
- **Trade-off:** Adds four well-maintained npm packages (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `@ai-sdk/anthropic`) to `@repix/api`, isolated behind an internal adapter boundary so they can be swapped without touching domain callers.
