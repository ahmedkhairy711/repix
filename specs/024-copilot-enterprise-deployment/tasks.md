# Tasks: 024-copilot-enterprise-deployment

- [x] T001 Add `CopilotPortalSessionDto` to `packages/contracts/src/copilot.ts` and build `@repix/contracts`.
- [x] T002 Implement 1-line declarative `autoInitFromScriptTag()` in `packages/embed-sdk/src/loader.ts` + tests, rebuild `copilot-widget.v1.js`, copy to `apps/web/public/`, and add `html_one_liner`, `chrome_extension`, and `nginx_cloudflare` recipes to Action Studio.
- [x] T003 Create official Manifest V3 Enterprise Chrome/Edge Extension package (`packages/chrome-extension`) with `managed_schema.json` (Google Workspace / Intune), domain matcher + unit tests, content injector, popup UI, vector SVG icon, and Vite production build.
- [x] T004 Add tenant-isolated `POST /api/v1/workspaces/:workspaceId/copilot/portal-session` endpoint in `@repix/api` + live Postgres E2E tests (`apps/api/test/copilot-portal.e2e-spec.ts`).
- [x] T005 Build Standalone Repix AI Assistant Portal (`apps/web/src/features/assistant/`), route `/app/assistant`, sidebar nav link, AR/EN i18n keys, and unit tests (`assistant-page.test.tsx`).
- [x] T006 Run `pnpm format` and full `pnpm check` CI gate across all packages.
