# Implementation Plan: Copilot Security Hardening & Public Legal Pages (030)

1. **`apps/api/src/modules/copilot/copilot-session-store.ts`**:
   - Guard `processLocalFetchSubmission` with `executionMode === ExecutionMode.BrowserProxy`, `requestedByExternalUserId: ctx.actor.externalUserId`, and `execution.status === CopilotRunStatus.AwaitingLocalFetch`.
2. **`apps/api/src/modules/copilot/copilot-identity.service.ts` + `copilot.controller.ts` + `copilot-orchestrator.service.ts`**:
   - Accept optional `requestOrigin` extracted from `@Headers('origin')` in `CopilotController` and validate it against `system.allowedDomains`, `system.baseUrl`, `WEB_APP_URL`, and `CORS_ORIGINS`.
3. **`apps/web/src/features/copilot-embed/use-host-bridge.ts`**:
   - Lock `hostOriginRef` from `event.origin` on `REPIX_INIT` and enforce origin checks on incoming/outgoing `postMessage`.
4. **`apps/web/src/features/legal/*` + `router.tsx` + `login-page.tsx`**:
   - Add bilingual `/privacy` and `/terms` lazy routes and link them from `/login`.
