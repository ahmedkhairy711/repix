# Implementation Plan: Vercel Web Deployment, Cross-Origin Sessions & Error Reporting (031)

1. **Web (`apps/web`):**
   - Create `apps/web/vercel.json` with monorepo build command, SPA rewrites, immutable asset caching, and embed-safe headers.
   - Normalize trailing slashes in `apps/web/src/lib/api-client.ts`.
   - Fix `apps/web/src/features/inbox/use-inbox-events.ts` to call `resolveApiUrl(...)`.
   - Update `apps/web/.env.example`.
2. **API (`apps/api`):**
   - Add `SESSION_COOKIE_SAME_SITE`, `SESSION_COOKIE_DOMAIN`, `TRUST_PROXY`, and `SENTRY_DSN` to `env.validation.ts`, `env.validation.spec.ts`, and `.env.example` (plus `ai-execution.service.spec.ts` and `auth.service.spec.ts`).
   - Update `SessionsService` to apply `SESSION_COOKIE_SAME_SITE` and optional `SESSION_COOKIE_DOMAIN`.
   - Update `main.ts` / `app.setup.ts` to enable Express `trust proxy` when `TRUST_PROXY=true`.
   - Create lightweight, zero-dep `apps/api/src/common/logging/sentry-reporter.ts` + unit tests (`sentry-reporter.spec.ts`) wired into `ApiExceptionFilter` for unhandled 5xx errors only (zero PII/secrets).
3. **Ops Docs:**
   - Add `docs/ops/vercel-deploy.md` with step-by-step Vercel + Railway/Render setup instructions.
