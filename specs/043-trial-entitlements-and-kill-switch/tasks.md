# Tasks: 043 — Trial Entitlements & Kill Switch

- [x] T001 Define shared entitlement & platform-admin contracts in `packages/contracts/src/entitlements.ts` and extend `auth.ts`
- [x] T002 Add `PlanTier`, `planTier`, `trialEndsAt`, `statusReason` to Prisma schema + SQL migration + regenerate Prisma client
- [x] T003 Add `PLATFORM_ADMIN_EMAILS` and `DEFAULT_TRIAL_DAYS` to API env validation (keeping files ≤ 420 lines)
- [x] T004 Implement `TenantEntitlementsService` & pure tier evaluation helpers with co-located unit tests
- [x] T005 Enforce suspension, read-only trial expiry, and tier resource limits across guards, catalog, knowledge, memberships, and Copilot runtime
- [x] T006 Implement `PlatformAdminModule` (guard, service, controller, DTOs, audit logging, unit + negative security tests)
- [x] T007 Expose subscription metadata & `isPlatformAdmin` in `SessionStateDto` (`AuthService` & `MembershipsService`)
- [x] T008 Build `WorkspaceTrialBanner` + Paused Workspace screen + Upgrade CTA in `apps/web`
- [x] T009 Build `/app/platform-admin` UI with shimmer skeleton, live counts, quick extend/tier/suspend controls, and tests
- [x] T010 Run full verification (`format`, `lint`, `typecheck`, `test`, `test:e2e`, `build`) and merge PR to `main`
