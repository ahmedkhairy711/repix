# Tasks: 034 — AI-First Launch Polish & Built-in Workspace Knowledge Assistant

- [x] T001 Add Workspace Knowledge Chat DTO types to `packages/contracts/src/copilot.ts`.
- [x] T002 Harden Express security headers (`x-powered-by`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) in `apps/api/src/app.setup.ts`.
- [x] T003 Implement `WorkspaceKnowledgeChatDto`, `WorkspaceKnowledgeChatService`, controller endpoint, and module wiring in `apps/api/src/modules/copilot/`.
- [x] T004 Add unit tests (`workspace-knowledge-chat.service.spec.ts`) and E2E + cross-tenant tests (`copilot-portal.e2e-spec.ts`).
- [x] T005 Update `apps/web/index.html` metadata and `apps/web/src/app/router.tsx` cold-start waking hint.
- [x] T006 Add AR/EN i18n keys in `apps/web/src/lib/i18n/domains/copilot.ts` and adapt Login, Overview hero, and Analytics Grid for AI-first launch mode.
- [x] T007 Upgrade `apps/web/src/features/assistant/` with built-in Workspace Knowledge Assistant mode, starter prompt chips, citations, and unit tests.
- [x] T008 Run full CI gate (`format`, `lint`, `typecheck`, `test`, `test:e2e`, `build`).
