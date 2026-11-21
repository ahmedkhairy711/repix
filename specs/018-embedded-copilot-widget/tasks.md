# Tasks: Embedded Copilot Widget SDK & Action Studio UI (`018`)

- [x] T001 Create Spec `018-embedded-copilot-widget` specification and task checklist
- [x] T002 Create `packages/embed-sdk` (`@repix/copilot-widget`) with Vite library + IIFE `<script>` build, strict TypeScript, oxlint, and Vitest config
- [x] T003 Implement `local-fetch-bridge.ts` (same-origin path validator, CSRF cookie/meta reader, client-side `outputAllowlist` redactor) + unit tests
- [x] T004 Implement `loader.ts` (floating launcher, `Cmd+K` shortcut, origin-checked `postMessage` bridge, lifecycle API) + unit tests
- [x] T005 Implement `/embed/copilot` SSE client and Isolated Widget Iframe UI (`copilot-embed-page.tsx`: Chat + Action Confirmation Card + Level 1 bridge + Manager Approvals tab) + tests
- [x] T006 Implement Admin Action Studio (`/app/copilot`: Systems, Setup Snippets for Laravel/Node/.NET/Spring Boot, Actions + OpenAPI Import, Policy Rules, Approvals Inbox) + tests
- [x] T007 Wire routes in `apps/web/src/app/router.tsx`, nav item in `workspace-shell-page.tsx`, and AR/EN i18n copy in `messages.ts`
- [x] T008 Run full monorepo verification (`pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`)
