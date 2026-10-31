# Feature Specification: Tenant Membership, Team Invitations & Role-Based Access Control

**Feature Branch**: `003-team-rbac`

**Created**: 2026-11-01

**Status**: Approved

**Input**: User description: "Implement Feature F02: Tenant Membership, Team Invitations, and Role-Based Access Control (Owner, Admin, Agent) with strict tenant isolation, bilingual RTL/LTR Team UI, and vector SVG brand logo only."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Invite Teammates & Join a Workspace via Verified Google Identity (Priority: P1)

A business Owner or Admin invites receptionists, sales agents, or co-managers to their Repix workspace by entering the teammate's Google email address and choosing a role (`Agent`, `Admin`, or `Owner` when invited by an `Owner`). Because pilot businesses often coordinate with staff directly over chat before corporate email is set up, creating an invitation both dispatches an invitation message and provides a one-time shareable invitation link. When the invited person signs in with Google using that verified email address—either by opening the invitation link or by visiting Repix directly—they see their pending workspace invitation and join the business workspace in one click without creating a duplicate empty workspace.

**Why this priority**: Customer messaging is a team sport from day one—even a small clinic or retail store has an owner and at least one receptionist or sales agent handling customer inquiries and human handoffs.

**Independent Test**: Sign in as Workspace A's Owner, create an `Agent` invitation for `sara@clinic.eg`, sign in as `sara@clinic.eg` via Google, accept the invitation (via shareable link or pending-invitations prompt), and verify `sara@clinic.eg` lands inside Workspace A with `Agent` permissions.

**Acceptance Scenarios**:

1. **Given** an authenticated `Owner` or `Admin` in an active workspace, **When** they invite `sara@clinic.eg` with role `Agent`, **Then** a pending 7-day workspace invitation is recorded for that workspace, an invitation message is dispatched, and a one-time shareable acceptance link is returned once so the inviter can share it immediately.
2. **Given** an unauthenticated or newly signed-in user whose verified Google email matches a pending, non-expired invitation, **When** they open the shareable invitation link (or view `/onboarding/workspace` after Google Sign-In) and click **Accept invitation**, **Then** an active membership with the invited role is created (or reactivated if previously revoked), the invitation is marked accepted, their active workspace switches to that business, and they enter `/app`.
3. **Given** an authenticated user signed in with `wrong-person@clinic.eg`, **When** they attempt to accept an invitation addressed to `sara@clinic.eg`, **Then** the system rejects the acceptance, records an audit event, and grants zero access to the workspace.
4. **Given** an existing active member of Workspace A, **When** an `Owner` or `Admin` attempts to invite that member's email again to Workspace A, **Then** the system rejects the request clearly indicating that the person is already an active member of this workspace.

---

### User Story 2 - Manage Workspace Roster, Roles, Revocations & Last-Owner Safety (Priority: P1)

Workspace members open the **Team & Roles** screen (`/app/team`) in Arabic (`RTL`) or English (`LTR`) to see everyone who has access to their business workspace, their roles (`Owner`, `Admin`, `Agent`), and—for `Owner` and `Admin` users—any pending invitations. Owners and Admins can adjust teammate roles as responsibilities change, revoke pending invitations sent by mistake, and immediately revoke a departing staff member's access while guaranteeing that every workspace always keeps at least one active `Owner`.

**Why this priority**: Staff turnover in clinics, shops, and restaurants is frequent; owners need instant, trustworthy control over who can read customer conversations and manage business settings without risking accidental workspace lockout.

**Independent Test**: Populate a workspace with an `Owner`, an `Admin`, and an `Agent`; verify role updates (`Agent` → `Admin`), verify that attempting to demote or revoke the sole `Owner` is blocked, and verify that revoking the `Agent` immediately clears their active access to that workspace while preserving any other workspaces they belong to.

**Acceptance Scenarios**:

1. **Given** any active workspace member (`Owner`, `Admin`, or `Agent`), **When** they open `/app/team`, **Then** they see the active member directory (name, email, avatar or initials, role badge, join date) rendered natively in their chosen language (`ar` RTL or `en` LTR), while management actions and pending invitations are shown only to `Owner` and `Admin`.
2. **Given** an `Owner` in a workspace with only one active `Owner`, **When** they attempt to demote themselves to `Admin`/`Agent` or revoke their own `Owner` membership, **Then** the system blocks the change with a clear last-owner protection message so the workspace cannot become ownerless.
3. **Given** an `Owner` or `Admin` revoking an active `Agent`'s membership in Workspace A, **When** the revocation completes, **Then** the member's status in Workspace A becomes `revoked`, any open sessions for that user pointing at Workspace A are immediately de-scoped from Workspace A, and subsequent Workspace A requests from that user are denied, while their membership in an unrelated Workspace B remains untouched.
4. **Given** a pending workspace invitation, **When** an `Owner` or `Admin` revokes that invitation, **Then** its token and pending invite prompt can no longer be accepted.

---

### User Story 3 - Enforce Role Hierarchy & Cross-Tenant Boundaries Everywhere (Priority: P1)

Every workspace operation enforces both active membership in that exact workspace and the caller's role (`Owner`, `Admin`, `Agent`). An `Agent` cannot invite users, view pending invitation emails, change roles, or remove members; an `Admin` cannot promote anyone (including themselves) to `Owner` or alter/remove an existing `Owner`; and no user in Workspace A can ever inspect or mutate memberships or invitations belonging to Workspace B.

**Why this priority**: Multi-tenant isolation and least-privilege role enforcement are non-negotiable security foundations required before connecting live WhatsApp or Messenger customer channels (`F04`–`F09`).

**Independent Test**: Issue API requests as Workspace A's `Agent`, Workspace A's `Admin`, and Workspace B's `Owner` against Workspace A's membership and invitation endpoints, verifying `403` denials and audit log entries on every unauthorized or cross-tenant attempt.

**Acceptance Scenarios**:

1. **Given** an active `Agent` in Workspace A, **When** they call any endpoint to list pending invitations, create an invitation, change a member's role, or revoke a member, **Then** the system denies the action (`403`) due to insufficient role and records an authorization denial audit event.
2. **Given** an active `Admin` in Workspace A, **When** they attempt to invite someone as `Owner`, promote a member to `Owner`, change an `Owner`'s role, or revoke an `Owner`, **Then** the system denies the action (`403`) and records an authorization denial audit event.
3. **Given** an authenticated `Owner` of Workspace B who has no active membership in Workspace A, **When** they attempt to list members, invite users, or modify memberships/invitations in Workspace A, **Then** the system denies the request (`403`) with zero information leakage about Workspace A and records a cross-tenant denial audit event.

---

### Edge Cases

- **Re-inviting an email with an existing pending invitation**: Creating a new invitation for the same `(workspace, email)` replaces/revokes any prior pending invitation for that email in that workspace and issues a fresh 7-day token and role so duplicate pending rows never accumulate.
- **Re-inviting a previously revoked member**: When a previously `revoked` member accepts a new valid invitation for the same workspace, their existing membership record transitions cleanly back to `active` with the newly invited role rather than failing on a duplicate membership constraint.
- **Expired or already-used invitation links**: Visiting or submitting an expired (> 7 days), revoked, or already-accepted invitation token displays a clear localized error state without modifying any membership.
- **Suspended user or suspended workspace**: Disabled user accounts and suspended workspaces cannot create, list, or accept workspace invitations.
- **Raw invitation tokens in logs and listings**: Raw invitation tokens are shown once at creation time only; subsequent invitation list responses never include raw tokens, and HTTP/application logs redact invitation tokens completely.
- **Brand visual integrity**: Every Team, Invitation Acceptance, Onboarding, and Shell screen renders the Repix mark exclusively via vector SVG (`RepixLogo` / `RepixMark`), never raster `.png` assets.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST enforce role-based access control (`owner`, `admin`, `agent`) alongside active workspace membership on every workspace-scoped endpoint, distinguishing cross-tenant access denials from insufficient-role denials.
- **FR-002**: System MUST allow any active workspace member (`owner`, `admin`, `agent`) to list active members of their workspace, returning member ID, user ID, full name, email, avatar URL, role, and join timestamp scoped strictly to that workspace.
- **FR-003**: System MUST allow `owner` and `admin` members to create 7-day workspace invitations for a normalized email address and target role, restricting the `owner` target role exclusively to callers who already hold the `owner` role.
- **FR-004**: System MUST store only a cryptographic one-way hash of each invitation token at rest, return the raw acceptance URL only in the initial creation response (and via the outbound mail port), and redact invitation tokens from all structured logs.
- **FR-005**: System MUST supersede any existing `pending` invitation for the same `(tenant_id, email)` when a new invitation is created, and MUST reject invitations targeting an email that already holds an `active` membership in that workspace.
- **FR-006**: System MUST allow `owner` and `admin` members to list `pending` (non-expired) invitations for their workspace and to revoke any pending invitation in their workspace (`admin` cannot revoke an `owner`-role invitation).
- **FR-007**: System MUST allow an authenticated user with an active account to view pending non-expired invitations matching their verified email address and to accept a valid pending invitation (either by invitation ID or by one-time token) only when their authenticated email matches the invited email case-insensitively.
- **FR-008**: Accepting a valid invitation MUST atomically mark the invitation `accepted`, create an `active` workspace membership (or reactivate a `revoked` membership with the invited role), set the user's current session active workspace to that tenant, and record an audit log entry.
- **FR-009**: System MUST allow `owner` and `admin` members to update another member's role and to revoke a member's access within hierarchy rules: `admin` callers MUST NOT modify or revoke `owner` members or assign the `owner` role, and no operation MAY demote or revoke the last remaining active `owner` of a workspace.
- **FR-010**: Revoking a member's access MUST atomically mark their membership `revoked` and re-point or clear `activeTenantId` on any active sessions belonging to that user that were scoped to the revoked workspace.
- **FR-011**: System MUST record structured audit log events (`tenant_id`, `actor_user_id`, `action`, `outcome`, `target_type`, `target_id`, `request_id`) for invitation creation, invitation revocation, invitation acceptance, role updates, membership revocations, and role/tenant authorization denials.
- **FR-012**: Web application MUST provide a bilingual (`ar` RTL and `en` LTR) **Team & Roles** view (`/app/team`) reachable from the workspace navigation sidebar, an **Accept Invitation** route (`/invitations/accept`), and a pending-invitations prompt on `/onboarding/workspace`, covering loading, empty, error, and pending/disabled UI states and using only vector SVG brand marks.

### Key Entities _(include if feature involves data)_

- **Tenant Membership (`TenantMember`)**: Links a `User` to a `Tenant` (`tenant_id`) with a `TenantRole` (`owner`, `admin`, `agent`) and `MembershipStatus` (`active`, `revoked`). Uniquely constrained per `(tenant_id, user_id)`.
- **Workspace Invitation (`WorkspaceInvitation`)**: Scoped to a `Tenant` (`tenant_id`), stores normalized invitee `email`, target `role`, `tokenHash` (SHA-256 hex, unique), `status` (`pending`, `accepted`, `revoked`), `invitedByUserId`, `expiresAt`, `acceptedAt`, and `acceptedByUserId`.
- **Audit Log (`AuditLog`)**: Immutable security and governance trail capturing actor, tenant, target membership/invitation, outcome (`success`, `denied`, `failure`), and correlation ID.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: An `Owner` or `Admin` can invite a teammate and obtain a shareable acceptance link in under 15 seconds, and an invited teammate signing in with Google can join the workspace in 1 click without creating an unwanted extra workspace.
- **SC-002**: 100% of cross-tenant requests and unauthorized role escalation attempts (`Agent` mutating team, `Admin` mutating/granting `Owner`, mismatched email accepting invite) are blocked and recorded in the audit log in automated verification suites.
- **SC-003**: 100% of attempts to remove or demote the sole active `Owner` of a workspace are prevented, guaranteeing zero ownerless workspaces.
- **SC-004**: Revoking a member removes their access to the workspace immediately (0 subsequent authorized requests allowed on existing sessions), while keeping 100% of their other workspace memberships intact.
- **SC-005**: Zero raw invitation tokens, session cookies, or OAuth secrets appear in structured logs or subsequent list responses, and 100% of Team & Invitation screens pass RTL (`ar`) and LTR (`en`) component checks using exclusively vector SVG brand assets.

## Assumptions

- Repix authenticates users via Google OAuth 2.0 (`002-google-oauth`), which guarantees that every signed-in `User.email` is a Google-verified email address (`email_verified = true`).
- Invitations expire 7 days (`168` hours) after creation by default, which balances security with practical SME staff onboarding schedules.
- Outbound invitation emails use the existing `MailSender` port (`LogOutboxMailSender` in local/pilot environments before SMTP/transactional email provider configuration), complemented by the one-time shareable invitation URL returned on creation so Pilot onboarding never blocks on external email deliverability.
- Platform Admin cross-tenant support operations remain deferred to `F15: Platform Admin & Operational Health` per the product roadmap.
