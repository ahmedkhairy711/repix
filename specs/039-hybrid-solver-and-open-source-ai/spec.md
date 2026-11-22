# Feature Specification: 039 — Hybrid Deterministic Solver & Open-Source AI Provider

## Problem Statement

1. Workspaces should not pay LLM token fees (or hit AI credential failures) for straightforward Knowledge Base lookups such as greetings, listing approved services/prices, listing company policies, sharing branch/contact info, or exact high-confidence FAQ matches.
2. Workspaces and platform operators want freedom from proprietary LLM lock-in by connecting open-source or self-hosted models (Groq, OpenRouter, DeepSeek, Ollama, vLLM) via standard OpenAI-compatible `/v1/chat/completions` endpoints while preserving strict tenant isolation, SSRF protection, and encrypted key storage.

## Requirements

### Functional

1. **Tier 0 Deterministic Knowledge Solver (`WorkspaceKnowledgeChatService`):**
   - Before invoking an external LLM, evaluate a pure deterministic solver against the workspace's approved Knowledge Entries and Business Profile.
   - Handle at zero token cost (`provider: 'deterministic-solver'`, `model: 'repix-solver-v1'`, `grounded: true`):
     - Greetings/help when workspace knowledge exists.
     - Direct catalog queries: services & prices, policies, branches & contact info.
     - Single high-confidence FAQ / entry lookups from `KnowledgeSearchService` (when not an open-ended creative/comparison prompt).
   - Persist solved turns identically in `AssistantThread` / `AssistantMessage` and stream cleanly via SSE (`thread.ready` → `message.delta` → `message.completed`).
2. **Open-Source / Custom OpenAI-Compatible Provider (`openai_compatible`):**
   - Extend `AiProviderId` with `openai_compatible` and add nullable `base_url` on `TenantAiConfig`.
   - Support both BYO-Key (per-workspace `baseUrl`, custom `model`, optional encrypted `apiKey`) and Managed platform env (`AI_OPENAI_COMPATIBLE_BASE_URL`, `AI_OPENAI_COMPATIBLE_API_KEY`).
   - Use standard Chat Completions API (`.chat(model)`) for full compatibility with Groq, OpenRouter, DeepSeek, Ollama, and vLLM.
   - Enforce HTTPS and SSRF host validation on `baseUrl` in production (allowing loopback only in non-production when `ALLOW_LOCAL_DEV_EGRESS=true`).
3. **Web UI (`AI Settings` & `Assistant`):**
   - Expose `Open-Source / OpenAI-Compatible` in `/app/settings/ai` with 1-click quick presets (Groq, OpenRouter, DeepSeek, Ollama/vLLM), `Base URL` field, and custom `Model ID` field.
   - Display a subtle `Instant Solver · 0 tokens` / `حل مباشر · 0 توكن` indicator on solver-answered assistant replies.

## Non-Goals

- Training or fine-tuning a custom foundation model from scratch.
- Hosting GPU inference infrastructure inside the Repix API container.
