# Implementation Plan: 037 — Assistant Screen Redirects, Shimmer Skeletons & 1-Click Sample Knowledge

- **Contracts (`packages/contracts/src/{copilot,knowledge}.ts`):** Add `WorkspaceKnowledgeActionLinkDto`, extend `WorkspaceKnowledgeChatResponseDto` with `actions?`, and add `SeedSampleKnowledgeResultDto`.
- **API (`apps/api`):**
  - `src/modules/copilot/workspace-knowledge-chat.service.ts`: natural greeting recognition + structured `actions` redirects on empty-knowledge replies.
  - `src/modules/knowledge/knowledge-demo-seeder.service.ts`: focused service (≤ 150 lines) seeding 4 approved AR/EN sample entries idempotently via `KnowledgeService`.
  - `src/modules/knowledge/knowledge.controller.ts` & `knowledge.module.ts`: register `KnowledgeDemoSeederService` and expose `POST /api/v1/workspaces/:workspaceId/knowledge/seed-sample` (Owner/Admin only).
  - Tests: update `workspace-knowledge-chat.service.spec.ts` and `test/copilot-portal.e2e-spec.ts` (seed-sample + grounded reply + cross-tenant `403` + Agent `403`).
- **Web (`apps/web`):**
  - `src/styles/globals.css`: directional shimmer gradient wave on `.repix-skeleton` (RTL-aware, dark/light safe, reduced-motion safe).
  - `src/lib/i18n/domains/copilot.ts`: AR/EN strings for 1-click sample seeding & assistant redirects.
  - `src/features/knowledge/{knowledge-api.ts,knowledge-page.tsx}`: `seedSample` API method + 1-click button in empty state.
  - `src/features/assistant/{use-assistant-portal.ts,assistant-page.tsx,assistant-page.test.tsx}`: structured shimmer skeleton, clickable redirect `<Link>` buttons inside chat bubbles, clickable citations, and 1-click sample seed button for managers.
- **Verification:** Full CI gate (`contracts build`, `format`, `lint`, `typecheck`, `test`, `test:e2e`, `build`).
