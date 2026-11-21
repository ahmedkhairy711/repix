# Implementation Plan: 024-copilot-enterprise-deployment

1. **Contracts (`@repix/contracts`):**
   - Add `CopilotPortalSessionDto` to `packages/contracts/src/copilot.ts`.
2. **Pillar 1 — Declarative 1-Line Auto-Init (`packages/embed-sdk` + Action Studio):**
   - Add `autoInitFromScriptTag()` to `packages/embed-sdk/src/loader.ts` and invoke safely on browser load from `packages/embed-sdk/src/index.ts`.
   - Cover declarative attributes (`data-repix-key`, `data-repix-token-key`, `data-repix-locale`, `data-repix-theme`, auto-derived `widgetBaseUrl` from `script.src`, and duplicate-mount guard) in `loader.test.ts`.
   - Rebuild `packages/embed-sdk` and update `apps/web/public/copilot-widget.v1.js`.
   - Expand `apps/web/src/features/action-studio/setup-snippets.ts` and `action-studio-page.tsx` with `html_one_liner`, `chrome_extension`, and `nginx_cloudflare` tabs.
3. **Pillar 2 — Official Manifest V3 Enterprise Browser Extension (`packages/chrome-extension`):**
   - Create workspace package `@repix/chrome-extension` with `manifest.json`, `managed_schema.json` (Google Workspace / Intune Managed Storage schema), `icons/icon.svg` (Repix vector SVG mark), `src/matcher.ts` + `src/matcher.test.ts`, `src/content.ts`, `src/popup.ts`, `popup.html`, Vite build config, and `README.md`.
   - Verify `lint`, `typecheck`, `test`, and `build` run cleanly via Turborepo.
4. **Pillar 3 — Standalone Repix AI Assistant Portal (`@repix/api` + `@repix/web`):**
   - Add `WorkspaceCopilotPortalController` (`POST /api/v1/workspaces/:workspaceId/copilot/portal-session`) guarded by `SessionAuthGuard`, `WorkspaceMembershipGuard`, and `WorkspaceRoleGuard`, minting short-lived HS256 Host JWTs for `server_act_as` systems (with strict tenant isolation and auditability).
   - Add live PostgreSQL E2E tests in `apps/api/test/copilot-portal.e2e-spec.ts` covering Level 3 JWT minting + end-to-end stream, Level 1/2 mode handling, and cross-tenant negative tests (`403` / `404`).
   - Build `apps/web/src/features/assistant/` (`assistant-api.ts`, `assistant-page.tsx`, `assistant-page.test.tsx`), route `/app/assistant`, sidebar navigation link, and AR/EN i18n copy.
5. **Verification:**
   - Run `pnpm format` and full `pnpm check` CI gate across all workspace packages.
