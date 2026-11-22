# Feature Specification: Trial Entitlements, Soft Beta Limits & Platform Admin Kill Switch

**Feature Branch**: `feat/043-trial-entitlements-and-kill-switch`
**Created**: 2026-11-22
**Status**: Approved

## User Scenarios & Testing

### User Story 1 — 30-Day Beta Trial with Transparent Remaining Time (Priority: P1)

As a new workspace owner signing up for Repix, I automatically receive a 30-day free trial (`planTier = trial`, `trialEndsAt = now + 30 days`) with generous Beta limits (2 external CRM systems, 25 actions, 150 knowledge entries, 5 members, 500,000 monthly AI tokens) and clear visibility into my plan status and upgrade contact option.

- **Acceptance Criteria:**
  1. Newly created workspaces default to `planTier = trial` and `trialEndsAt = createdAt + DEFAULT_TRIAL_DAYS` (default `30`).
  2. Authenticated session state (`GET /api/v1/auth/me`) exposes `planTier`, `status`, `trialEndsAt`, `statusReason`, `accessState` (`active | trial_expiring | trial_expired | suspended`), `daysRemaining`, and `entitlements` on each `WorkspaceSummaryDto`.
  3. When a trial has ≤ 7 days remaining, the workspace layout shows a calm banner with an Upgrade CTA button (`VITE_UPGRADE_CONTACT_URL`).

### User Story 2 — Safe Read-Only Expiry & Instant Kill Switch (Priority: P1)

As the Repix founder, I need expired trials to automatically stop mutations and AI/Copilot execution (while preserving customer data in read-only mode), and I need an instant Kill Switch (`status = suspended`) to pause any workspace at any time.

- **Acceptance Criteria:**
  1. When `status === 'suspended'`, all workspace API requests return `403 WORKSPACE_SUSPENDED`, embedded Copilot requests fail closed, and the Web UI displays a respectful "Workspace Paused" screen with Upgrade/Support CTA without deleting tenant data.
  2. When `planTier === 'trial'` and `trialEndsAt <= now`, `GET`/`HEAD` workspace reads continue to work (read-only), while mutating workspace calls (`POST`/`PUT`/`PATCH`/`DELETE`) and embedded Copilot runs return `403 TRIAL_EXPIRED`.
  3. Resource creation endpoints enforce tier limits (`maxExternalSystems`, `maxActions`, `maxKnowledgeEntries`, `maxMembers`) and return structured conflict error codes (`EXTERNAL_SYSTEM_LIMIT_REACHED`, `ACTION_DEFINITION_LIMIT_REACHED`, `KNOWLEDGE_LIMIT_REACHED`, `MEMBER_LIMIT_REACHED`).

### User Story 3 — Allowlisted Platform Super-Admin Panel (Priority: P1)

As the Repix founder, I want a clean Platform Admin screen inside Repix (`/app/platform-admin`) visible strictly to my allowlisted email (`PLATFORM_ADMIN_EMAILS` env var, fail-closed on backend) so I can view all workspaces with live usage counts, extend trials (`+14d` / `+30d`), change plan tiers (`trial | starter | growth | enterprise`), or suspend/reactivate any workspace in 1 click.

- **Acceptance Criteria:**
  1. `PlatformAdminGuard` checks server-verified `session.user.email` against `PLATFORM_ADMIN_EMAILS` (case-insensitive); when empty or non-matching, returns `403 PLATFORM_ADMIN_REQUIRED` and records an audit log entry.
  2. `GET /api/v1/platform-admin/workspaces` lists workspaces with owner email, plan tier, status, trial expiry, and live resource counts (members, systems, actions, knowledge entries, monthly AI requests).
  3. `PATCH /api/v1/platform-admin/workspaces/:workspaceId/subscription` updates `planTier`, `status`, `trialEndsAt` or `extendTrialDays`, and `statusReason`, recording `AuditAction.PlatformTenantUpdated`.
  4. Sidebar link and `/app/platform-admin` route are hidden for all non-allowlisted users.
