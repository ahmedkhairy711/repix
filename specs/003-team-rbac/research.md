# Phase 0 Research: Tenant Membership, Team Invitations & Role-Based Access Control (`003-team-rbac`)

## Decision 1: Declarative Role Enforcement (`@Roles` + `WorkspaceRoleGuard`)

- **Decision**: Introduce a `@Roles(...roles: TenantRole[])` decorator (`apps/api/src/common/decorators/roles.decorator.ts`) paired with `WorkspaceRoleGuard` (`apps/api/src/common/guards/workspace-role.guard.ts`) applied alongside `WorkspaceMembershipGuard`.
- **Rationale**:
  - `WorkspaceMembershipGuard` already resolves the caller's active membership in the target workspace (`tenant_id`) from PostgreSQL and attaches `WorkspaceSummaryDto` (including `role: 'owner' | 'admin' | 'agent'`).
  - Keeping tenant-membership verification (`403 TENANT_ACCESS_DENIED`, audit `workspace.access_denied`) separate from role-level authorization (`403 INSUFFICIENT_ROLE`, audit `workspace.role_denied`) satisfies Constitution §I ("enforce authorization: role + tenant membership") while giving frontend clients deterministic error codes without leaking cross-tenant metadata.
- **Alternatives considered**:
  - Inline `if (workspace.role !== ...)` checks inside every service method alone: error-prone to forget on future endpoints; guard + service-level hierarchy checks provide defense-in-depth.

## Decision 2: Role Hierarchy & Last-Owner Invariant

- **Decision**:
  - `owner` (`rank 3`): Can list members, list/create/revoke invitations for `owner` | `admin` | `agent`, update member roles across `owner` | `admin` | `agent`, and revoke members—subject to the **Last-Owner Invariant** (at least 1 active `owner` must remain in `tenant_members` for that `tenant_id`, enforced inside a database transaction).
  - `admin` (`rank 2`): Can list members, list/create/revoke invitations for `admin` | `agent` only (never `owner`), update roles between `admin` ↔ `agent` on non-`owner` members, and revoke `admin` | `agent` members (cannot modify or revoke any `owner`, and cannot revoke their own membership via admin team management).
  - `agent` (`rank 1`): Can list active workspace members (`GET /api/v1/workspaces/:workspaceId/members`) and view `/app/team` in read-only mode; denied (`403 INSUFFICIENT_ROLE`) on all invitation and member mutation endpoints.
- **Rationale**: Matches Execution Plan v2 §4 (`Owner`, `Admin`, `Agent` responsibilities) and prevents accidental ownerless workspaces (`409 LAST_WORKSPACE_OWNER`).
- **Alternatives considered**:
  - Allowing `admin` to promote users to `owner`: rejected as a privilege-escalation vulnerability (`admin` could promote themselves to `owner`).

## Decision 3: Dual-Path Google-Verified Workspace Invitations

- **Decision**:
  - Persist invitations in `workspace_invitations` (`tenant_id`, normalized lowercase `email`, `role`, `token_hash` `CHAR(64)` SHA-256 hex, `status`: `pending` | `accepted` | `revoked`, `invited_by_user_id`, `expires_at` = +7 days, `accepted_at`, `accepted_by_user_id`).
  - Creating an invitation (`POST /api/v1/workspaces/:workspaceId/invitations`) runs in a transaction: rejects if `email` already has an `active` `TenantMember` in `workspaceId` (`409 MEMBER_ALREADY_ACTIVE`), marks any existing `pending` invitation for `(workspaceId, email)` as `revoked` (superseded), inserts the new `pending` invitation with `hashOpaqueToken(rawToken)`, dispatches `MailSender.sendWorkspaceInvitationEmail(...)`, and returns `inviteUrl` (`${WEB_APP_URL}/invitations/accept?token=${rawToken}`) **once** in the `201` response.
  - Invited teammates can accept via **either**:
    1. **One-time token link** (`POST /api/v1/invitations/accept` with `{ token }`), OR
    2. **Authenticated email-matched pending invite** (`GET /api/v1/invitations/mine` + `POST /api/v1/invitations/:invitationId/accept`), surfaced automatically on `/onboarding/workspace` and `/app/team`.
  - Both acceptance paths require an authenticated active `User` whose normalized Google-verified `email` equals `invitation.email` (`403 INVITATION_EMAIL_MISMATCH` otherwise).
- **Rationale**:
  - In Egypt Pilot deployments, owners frequently message staff on WhatsApp rather than corporate email; returning the one-time `inviteUrl` on creation + surfacing pending invites automatically on Google Sign-In makes onboarding instant even without SMTP configured, while email-match verification prevents forwarded links from granting unauthorized access.
- **Alternatives considered**:
  - Open bearer-link acceptance without email matching: rejected because anyone who intercepted a forwarded link could join the tenant with another Google account.

## Decision 4: Safe Post-OAuth Return Path (`returnTo`) & Immediate Session De-Scoping

- **Decision**:
  - Extend `GET /api/v1/auth/google/start` to accept an optional `returnTo` query parameter validated strictly as a same-origin relative path (`startsWith('/') && !startsWith('//') && !startsWith('/\\')`, max 512 chars), signed inside `repix_oauth_state`, and sanitize `returnTo` query embedded tokens in `sanitizeLoggedUrl`.
  - When revoking a `TenantMember`, run a single Prisma transaction that updates `TenantMember.status = 'revoked'` AND updates all non-revoked `Session` rows for `targetUserId` where `activeTenantId = workspaceId` to point to the user's earliest remaining active workspace (or `null` if none remain).
- **Rationale**: Guarantees seamless unauthenticated `/invitations/accept?token=...` → Google OAuth → `/invitations/accept?token=...` UX without open-redirect risk, and ensures instant workspace session revocation (`SC-004`).
- **Alternatives considered**:
  - Waiting for session TTL expiry to drop revoked workspace access: violates Constitution §I.

## Decision 5: Workspace Shell Layout & Vector-Only Brand Assets

- **Decision**:
  - Extract a shared authenticated workspace shell layout (`WorkspaceLayout` in `apps/web/src/features/workspace/workspace-shell-page.tsx`) with live sidebar + mobile navigation links between **Overview** (`/app`) and **Team & Roles** (`/app/team`), using `<RepixLogo />` vector SVG exclusively (zero `.png` or raster brand marks).
  - Retire the unused `PasswordResetToken` Prisma model left over from `001` only if safe, or leave untouched to keep `003` migration strictly additive (`Constitution: Destructive migrations never run in production without a verified backup and rollback plan` — therefore keep `003` migration 100% additive!).
- **Rationale**: Additive-only migration (`CREATE TYPE invitation_status`, `CREATE TABLE workspace_invitations`) has zero destructive risk and aligns strictly with Constitution §Technology & Architecture Constraints.
