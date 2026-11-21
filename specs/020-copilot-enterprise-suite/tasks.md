# Tasks: 020-copilot-enterprise-suite

- [x] T001 Update `@repix/contracts` (`actions.ts`, `copilot.ts`) with Audit/Bulk DTOs and `theme` in `REPIX_INIT`, then build `@repix/contracts`.
- [x] T002 Export `KnowledgeSearchService` in `KnowledgeModule` and wire built-in `repix_search_knowledge` tool in `CopilotModule` & `CopilotOrchestratorService`.
- [x] T003 Add `GET :systemId/audit` and `POST :systemId/actions/bulk-toggle` endpoints + DTOs + service methods in `action-catalog`, plus cross-tenant negative & happy-path E2E tests in `action-catalog.e2e-spec.ts`.
- [x] T004 Add `theme` option (`'light' | 'dark' | 'auto'`) to `packages/embed-sdk/src/loader.ts` + tests in `loader.test.ts`.
- [x] T005 Upgrade `copilot-markdown.tsx` with UTF-8 BOM CSV table export button and safe clickable internal links (`onNavigate`), plus unit tests in `copilot-markdown.test.tsx`.
- [x] T006 Upgrade `copilot-embed-page.tsx` with Multi-Step Level 1 local fetch loop (up to 4 hops), `sessionStorage` persistence + New Chat button, Voice-to-Text input, theme sync, and `REPIX_NAVIGATE` wiring + unit tests.
- [x] T007 Upgrade Action Studio (`action-studio-api.ts`, `action-studio-page.tsx`, `messages.ts`) with Activity & Audit tab, action search filter, and Bulk Enable Tier 0 Read Actions button.
- [x] T008 Add `docs/embedded-copilot/laravel-starter/RepixExportOpenApiCommand.php` and update Laravel starter README.
- [x] T009 Rebuild `@repix/contracts` & `@repix/copilot-widget`, run `pnpm format`, and pass full `pnpm check` gate.
