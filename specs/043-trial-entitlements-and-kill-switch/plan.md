# Implementation Plan: 043 — Trial Entitlements & Kill Switch

1. **Contracts (`packages/contracts`):**
   - Add `PlanTier`, `WorkspaceStatus`, `WorkspaceAccessState`, `WorkspaceEntitlementsDto`, `PLAN_TIER_ENTITLEMENTS`, `PlatformAdminWorkspaceDto`, `UpdateTenantSubscriptionInput` in `packages/contracts/src/entitlements.ts`.
   - Extend `AuthErrorCode` with `TrialExpired`, `WorkspaceSuspended`, `MemberLimitReached`, `PlatformAdminRequired`.
   - Extend `WorkspaceSummaryDto` with optional subscription/entitlement metadata and `SessionStateDto` with `isPlatformAdmin?: boolean`.

2. **Database (`apps/api/prisma`):**
   - Add `enum PlanTier { trial starter growth enterprise }` and `planTier`, `trialEndsAt`, `statusReason` on `model Tenant`.
   - Create additive SQL migration `20261122120000_add_tenant_plan_and_trial`.

3. **Backend (`apps/api`):**
   - Add `PLATFORM_ADMIN_EMAILS` and `DEFAULT_TRIAL_DAYS` (default `30`) to `env.validation.ts` (extracting pure env helpers to `env-parsers.util.ts` to respect `max-lines: 420`).
   - Add `PlatformAdminModule` (`platform-admin.guard.ts`, `platform-admin.service.ts`, `platform-admin.controller.ts`, DTOs, unit tests).
   - Add `TenantEntitlementsService` in `modules/tenants/tenant-entitlements.service.ts` computing access state, days remaining, and enforcing tier limits (`ExternalSystemsService`, `ActionDefinitionsService`, `KnowledgeService`, `MembershipsService`, `CopilotIdentityService`, `WorkspaceMembershipGuard`).
   - Update `TenantsService.createWorkspaceInTx` to initialize `trialEndsAt = now + DEFAULT_TRIAL_DAYS` and `TenantAiConfig` defaults cleanly.

4. **Frontend (`apps/web`):**
   - Add `UPGRADE_CONTACT_URL` in `feature-flags.ts` (from `VITE_UPGRADE_CONTACT_URL`) and bilingual EN/AR copy in `apps/web/src/lib/i18n/domains/entitlements.ts`.
   - Add `WorkspaceTrialBanner` (expiring countdown, read-only expired notice, and full paused-workspace lock card with Upgrade CTA) inside `WorkspaceLayout`.
   - Add lazy-loaded `/app/platform-admin` page (`PlatformAdminPage` + shimmer skeleton + ConfirmDialog for Suspend/Activate) visible only when `session.isPlatformAdmin === true`.
