# Tasks: 019-copilot-pro-ux-and-routing

- [x] T001 Update `@repix/contracts` (`packages/contracts/src/copilot.ts`) with `previewSchema` on `CopilotActionProposalDto` and `REPIX_NAVIGATE` on `WidgetToHostMessage`, then build `@repix/contracts`.
- [x] T002 Implement bilingual Smart Tool Router (`apps/api/src/modules/copilot/tool-router.ts`) and unit tests (`tool-router.spec.ts`).
- [x] T003 Integrate `routePermittedActions`, enriched capability-hint system prompt, and `previewSchema` emission in `apps/api/src/modules/copilot/copilot-orchestrator.service.ts`.
- [x] T004 Add Postman Collection v2.0/v2.1 JSON auto-detection & parser to `apps/api/src/modules/action-catalog/openapi-importer.ts` and tests in `openapi-importer.spec.ts`.
- [x] T005 Upgrade `packages/embed-sdk/src/loader.ts` with `autoTrackRoute`, `resolvePageContext`, `onNavigate` (trusted relative path guard), clean History teardown, and unit tests in `loader.test.ts`.
- [x] T006 Upgrade `apps/web/src/features/copilot-embed/copilot-embed-page.tsx` with schema-driven Smart Confirmation Form (`enum`, `date`, `number`, `boolean`, `textarea`, labels) and route-aware starter chips + tests in `copilot-embed-page.test.tsx`.
- [x] T007 Add `react_spa` setup snippet in `apps/web/src/features/action-studio/setup-snippets.ts` and expose it + Postman v2.1 hint in `action-studio-page.tsx` and i18n messages.
- [x] T008 Build `@repix/contracts` and `@repix/copilot-widget`, run `pnpm format`, run full `pnpm check` gate, and verify live against running dev servers.
