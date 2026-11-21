# Tasks: Vercel Web Deployment, Cross-Origin Sessions & Error Reporting (031)

- [x] T001 Add `apps/web/vercel.json`, normalize `VITE_API_BASE_URL` in `api-client.ts`, and fix `use-inbox-events.ts` to use `resolveApiUrl`
- [x] T002 Add `SESSION_COOKIE_SAME_SITE`, `SESSION_COOKIE_DOMAIN`, `TRUST_PROXY`, and `SENTRY_DSN` to `env.validation.ts`, `SessionsService`, and `main.ts`
- [x] T003 Add zero-dep Sentry HTTP envelope reporter (`sentry-reporter.ts`) + unit tests and wire into `ApiExceptionFilter`
- [x] T004 Add `docs/ops/vercel-deploy.md` deployment guide
- [x] T005 Run full CI gate + 18 live Postgres E2E suites + build and commit cleanly
