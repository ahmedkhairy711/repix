# Implementation Plan: 039 — Hybrid Deterministic Solver & Open-Source AI Provider

1. **Database & Contracts:**
   - Add `openai_compatible` to Postgres enum `ai_provider_id` and `base_url VARCHAR(512)` to `tenant_ai_configs` via Prisma migration.
   - Extend `@repix/contracts` (`packages/contracts/src/ai.ts`) with `AiProviderId.OpenAiCompatible`, curated open-source catalog presets, `baseUrl` on config/test DTOs, and `isValidAiModelForProvider`.
2. **Backend AI Module (`apps/api/src/modules/ai/`):**
   - Add `AI_OPENAI_COMPATIBLE_BASE_URL` & `AI_OPENAI_COMPATIBLE_API_KEY` to `env.validation.ts`.
   - Validate `baseUrl` with SSRF protection (reject loopback/private IPs in production).
   - Pass optional `baseUrl` through `ResolvedAiCredentials`, `AiProviderFactoryPort`, `AiProviderFactory`, and `VercelAiAdapter` (`createOpenAI({ apiKey, baseURL }).chat(model)`).
3. **Backend Deterministic Solver (`apps/api/src/modules/copilot/`):**
   - Create pure `deterministic-knowledge-solver.ts` with co-located unit tests (`deterministic-knowledge-solver.spec.ts`).
   - Integrate Tier 0 fast-path into `WorkspaceKnowledgeChatService.chat` & `streamChat` before calling `AiExecutionService`.
4. **Frontend (`apps/web/src/features/ai-settings/` & `apps/web/src/features/assistant/`):**
   - Add `openai_compatible` provider selection, 1-click preset chips (Groq, OpenRouter, DeepSeek, Ollama/vLLM), `Base URL` input, and editable `Model` input in `AiSettingsPage` + `useAiSettings` + EN/AR i18n.
   - Show subtle solver badge (`provider === 'deterministic-solver'`) on instant zero-token assistant messages.
5. **Verification:**
   - Unit tests for deterministic solver, `VercelAiAdapter` open-source routing, `AiConfigService` SSRF validation, `AiSettingsPage`, and `AssistantPage`.
   - Full CI gate (`pnpm format`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:e2e`, `pnpm build`).
