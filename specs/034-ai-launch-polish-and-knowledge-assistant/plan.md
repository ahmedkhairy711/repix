# Implementation Plan: 034 — AI-First Launch Polish & Built-in Workspace Knowledge Assistant

## Architecture

- **Contracts (`packages/contracts/src/copilot.ts`):** Define `WorkspaceKnowledgeChatTurnDto`, `WorkspaceKnowledgeChatInput`, `WorkspaceKnowledgeCitationDto`, and `WorkspaceKnowledgeChatResponseDto`.
- **API (`apps/api`):**
  - `src/app.setup.ts`: disable `x-powered-by` on Express instance and register a lightweight security-headers middleware.
  - `src/modules/copilot/dto/workspace-knowledge-chat.dto.ts`: validated DTO (`message` 1..1500 chars, optional `locale`, optional bounded `history` ≤ 10 turns).
  - `src/modules/copilot/workspace-knowledge-chat.service.ts`: combines `KnowledgeSearchService.preview` (with graceful empty-term fallback to recent approved entries) + `BusinessProfile` lookup + `AiExecutionService.generate` (`AiFeatureSource.Copilot`). Never fabricates prices/policies; maps `AiExecutionError` to `503 ServiceUnavailableException` with safe error code.
  - `src/modules/copilot/workspace-copilot-portal.controller.ts`: expose `POST /api/v1/workspaces/:workspaceId/copilot/knowledge-chat` guarded by `SessionAuthGuard`, `WorkspaceMembershipGuard`, `WorkspaceRoleGuard`, and `@Throttle`.
- **Web (`apps/web`):**
  - `index.html`: OpenGraph + Twitter meta tags.
  - `src/app/router.tsx`: 4-second delayed cold-start message on `SessionBootstrapScreen`.
  - `src/lib/i18n/domains/copilot.ts`: AR/EN copy keys for AI-first launch & Workspace Knowledge Assistant.
  - `src/features/auth/auth-card-layout.tsx`, `src/features/workspace/workspace-overview-page.tsx`, `src/features/workspace/workspace-analytics-grid.tsx`: conditional AI-first copy & Knowledge Readiness KPI card when `!MESSAGING_CHANNELS_ENABLED`.
  - `src/features/assistant/{assistant-api.ts,use-assistant-portal.ts,assistant-page.tsx}`: built-in `__workspace_knowledge__` mode, starter prompt chips, grounded citation badges, and AI settings CTA on configuration errors.

## Verification

- Unit tests: `workspace-knowledge-chat.service.spec.ts`, `assistant-page.test.tsx`.
- E2E tests: `apps/api/test/copilot-portal.e2e-spec.ts` (headers, grounded knowledge chat with citations, cross-tenant `403` + zero data leakage).
- Full monorepo gate: `pnpm --filter @repix/contracts build && pnpm format && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e && pnpm build`.
