# Feature Specification: Authentication & Workspace

**Feature Branch**: `[001-auth-workspace]`

**Created**: 2026-10-31

**Status**: Draft

**Input**: User description: "F01 Authentication & Workspace — allow business owners and team members to register, sign in, manage sessions, recover passwords, and create or switch isolated multi-tenant business workspaces with Arabic RTL and English LTR support."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Register Account & Create First Business Workspace (Priority: P1)

A business owner visits Repix for the first time, creates a personal account using their full name, email address, and password, and sets up their first business workspace by providing the workspace name, preferred interface language (Arabic or English), and business timezone. Upon completion, they are automatically assigned the Owner role for that workspace and enter their isolated workspace dashboard.

**Why this priority**: Without account registration and initial workspace creation, no business can onboard onto Repix or establish the tenant boundary required by every downstream feature.

**Independent Test**: Can be tested end-to-end by registering a brand-new user, completing workspace creation in Arabic (RTL) or English (LTR), and verifying the user lands inside their newly created workspace as its Owner.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor on the registration screen, **When** they submit a valid full name, unique email address, compliant password, and workspace details (workspace name, language, timezone), **Then** their account and isolated workspace are created, they are recorded as the workspace Owner, and they are signed into that workspace.
2. **Given** a visitor registering with an email address that already has an account, **When** they submit the registration form, **Then** registration is rejected with a clear validation message without exposing private details of the existing account.
3. **Given** a signed-in user who created an account but closed the browser before naming their first workspace, **When** they return to the application, **Then** they are guided directly to complete workspace creation before accessing workspace screens.

---

### User Story 2 - Sign In, Persist Session & Sign Out Safely (Priority: P1)

A returning user signs in with their email and password, reaches their active workspace without re-entering credentials across page refreshes, and can sign out at any time so no one else using the same device can access business conversations.

**Why this priority**: Daily operational access for owners and agents depends on reliable sign-in and clean session termination on shared shop/clinic computers.

**Independent Test**: Can be tested independently by signing in with an existing account, refreshing the browser to confirm session continuity, signing out, and verifying protected workspace screens can no longer be opened.

**Acceptance Scenarios**:

1. **Given** an existing user with valid credentials, **When** they sign in, **Then** they are authenticated and directed to their last active workspace (or workspace creation if they belong to none).
2. **Given** a visitor submitting an unregistered email or an incorrect password, **When** they attempt to sign in, **Then** sign-in fails with a single generic invalid-credentials message that does not reveal whether the email address is registered.
3. **Given** an authenticated user inside a workspace, **When** they trigger Sign Out, **Then** their current session is immediately terminated and navigating back or refreshing redirects to the sign-in screen.

---

### User Story 3 - Enforce Workspace Isolation & Switch Active Workspace (Priority: P1)

Every workspace operates as a strictly isolated tenant boundary. A user who belongs to one workspace can never view, switch into, or modify another business's workspace, while a user who legitimately belongs to multiple workspaces (for example, an owner managing two branches or businesses) can switch their active workspace cleanly.

**Why this priority**: Tenant isolation is Repix's highest-priority constitutional rule; cross-business data exposure is unacceptable even at foundation stage.

**Independent Test**: Can be tested by creating Workspace A (User 1) and Workspace B (User 2), verifying User 1 is denied when attempting to read or select Workspace B, and verifying a user with membership in both workspaces can switch context and see only the selected workspace's identity.

**Acceptance Scenarios**:

1. **Given** User A is signed in as a member of Workspace A only, **When** User A attempts to access or switch to Workspace B, **Then** access is denied and an authorization failure event is recorded in the security audit trail.
2. **Given** User A holds active memberships in both Workspace A and Workspace B, **When** User A selects Workspace B from the workspace switcher, **Then** their active workspace context changes to Workspace B and all subsequent workspace views reflect Workspace B only.
3. **Given** an unauthenticated visitor, **When** they request any protected workspace screen or operation, **Then** access is denied and they are prompted to sign in.

---

### User Story 4 - Recover Forgotten Password & Revoke Active Sessions (Priority: P2)

A user who cannot remember their password requests a password reset using their email address, follows a time-limited single-use recovery link, sets a new password, and has all pre-existing sessions revoked automatically.

**Why this priority**: Self-service recovery prevents pilot businesses from being locked out during peak customer messaging hours without requiring manual support intervention.

**Independent Test**: Can be tested by requesting a reset link, completing the password change within the validity window, verifying all prior sessions are invalidated, and signing in with the new password.

**Acceptance Scenarios**:

1. **Given** a visitor on the forgot-password screen, **When** they submit any well-formed email address (registered or not), **Then** the system displays the same confirmation message and dispatches a time-limited single-use reset link only if an active account exists.
2. **Given** a user with a valid, unexpired reset link, **When** they submit a compliant new password, **Then** their password is updated, the reset link cannot be used again, all existing sessions for that user are revoked, and the user can sign in with the new password.
3. **Given** an expired or already-used reset link, **When** a user attempts to set a new password with it, **Then** the change is rejected with a clear message offering to request a fresh link.

---

### Edge Cases

- **Brute-force sign-in or reset abuse**: Repeated failed sign-in or password-reset requests from the same source or against the same account are throttled temporarily with a clear retry-later message.
- **Normalize email identity**: Leading/trailing spaces and uppercase/lowercase variations in email addresses (`Ahmed@Example.com` vs `ahmed@example.com`) resolve to the exact same account without creating duplicates.
- **Membership revoked or account deactivated mid-session**: If a user's account is disabled or their membership in the active workspace is removed while they have an open browser tab, their next workspace action is immediately rejected and they are redirected appropriately.
- **Duplicate submissions on slow connections**: Double-clicking "Create account", "Sign in", or "Create workspace" on slow mobile/shop networks disables in-flight controls and creates at most one account or workspace.
- **RTL & LTR switching on authentication and setup screens**: Switching interface language between Arabic (RTL) and English (LTR) preserves already-typed form inputs and flips directional layout cleanly.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST allow new users to register an account with a full name, valid unique email address (normalized case-insensitively), and a password of at least 8 characters.
- **FR-002**: System MUST store user credentials irreversibly protected and MUST never expose raw passwords, session secrets, or recovery tokens in responses or operational logs.
- **FR-003**: System MUST authenticate registered users via email and password and establish an authenticated session that persists across browser reloads until expiry or explicit sign-out.
- **FR-004**: System MUST return uniform, non-enumerating responses on failed sign-in and password-reset requests so attackers cannot probe which email addresses are registered.
- **FR-005**: System MUST enforce rate limiting on registration, sign-in, and password-reset attempts to protect accounts from automated credential stuffing and abuse.
- **FR-006**: System MUST allow authenticated users to sign out, immediately revoking the active session on the server rather than only clearing local browser state.
- **FR-007**: System MUST allow users to recover forgotten passwords via a single-use recovery token that expires within 60 minutes of issuance and revokes all active sessions for that account once completed.
- **FR-008**: System MUST require every authenticated user with zero workspace memberships to create a workspace before accessing workspace-scoped screens, and MUST allow existing users to create additional workspaces when needed.
- **FR-009**: Workspace creation MUST capture a workspace display name, unique URL-safe workspace identifier (slug), default interface/business language (`ar` or `en`), and business timezone (defaulting to `Africa/Cairo`), and MUST atomically assign the creating user the `Owner` role in that workspace.
- **FR-010**: System MUST resolve the active workspace on the server from verified membership of the authenticated user and MUST reject any request targeting a workspace in which the user does not hold an active membership.
- **FR-011**: System MUST allow an authenticated user with memberships in multiple workspaces to list their workspaces and switch their active workspace context.
- **FR-012**: System MUST record audit events (actor, workspace when applicable, timestamp, outcome, correlation identifier) for account registration, sign-in success/failure, sign-out, password reset, workspace creation, and unauthorized workspace access attempts.
- **FR-013**: All authentication and workspace setup screens MUST support both Arabic (RTL) and English (LTR), full keyboard navigation, accessible form labels, and explicit loading, validation-error, server-error, and disabled/submitting states.

### Key Entities

- **User Account**: Represents an individual person accessing Repix; holds full name, normalized unique email address, protected password credential, preferred UI language, account status (active/suspended), and creation/last-sign-in timestamps.
- **Session**: Represents an active authenticated sign-in for a User Account, including active workspace pointer, creation/expiry timestamps, and revocation state.
- **Password Reset Request**: Represents a single-use, time-bounded recovery authorization tied to a User Account, tracking expiration and consumption state.
- **Workspace (Tenant)**: The primary multi-tenant isolation boundary representing a single business on Repix; holds workspace name, unique slug, default language, timezone, status, and creation timestamp.
- **Workspace Membership**: Links a User Account to a Workspace with an assigned role (`Owner`, `Admin`, or `Agent`) and membership status, serving as the authoritative source for workspace access.
- **Audit Event**: Immutable security and workspace record capturing actor, target workspace (when applicable), action, outcome, correlation identifier, and timestamp for sensitive authentication and isolation events.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A new business owner can complete account registration and initial workspace creation in under 2 minutes on the first attempt in either Arabic or English.
- **SC-002**: 100% of simulated cross-workspace access attempts (a user of Workspace A attempting to read or mutate Workspace B) are blocked and recorded in the audit log.
- **SC-003**: Sign-in and password-reset responses leak zero account-existence differences between registered and unregistered email addresses across automated security checks.
- **SC-004**: 100% of signed-out sessions and pre-password-reset sessions are rejected immediately on subsequent protected requests.
- **SC-005**: All authentication and workspace setup journeys pass keyboard-only completion and render without layout overlap in both Arabic (RTL) and English (LTR) across desktop and mobile viewports.

## Assumptions

- **Primary authentication method**: Email and password authentication is sufficient for MVP; third-party social sign-in, enterprise SSO, and mandatory multi-factor authentication are out of scope for MVP (per Execution Plan §3.2).
- **Immediate pilot onboarding**: Newly registered owners can create their workspace immediately without blocking on mandatory email verification, while email verification can be added before self-serve public launch if abuse metrics warrant it.
- **Scope boundary with F02 (Tenant Membership & RBAC)**: `001-auth-workspace` establishes the `Workspace Membership` record and assigns the `Owner` role to the workspace creator; inviting additional team members (`Admin`, `Agent`), role changes, member removal, and fine-grained per-feature RBAC matrices are specified in `002-tenant-rbac` (`F02`).
- **Scope boundary with F03 (Business Profile & Onboarding)**: `001-auth-workspace` captures only the core workspace identity needed at creation (name, slug, language, timezone); rich business profile fields (description, industry vertical, branches, phone/contact info) and the guided onboarding checklist are specified in `003-business-onboarding` (`F03`).
- **Regional defaults**: Because Egypt is the primary launch market, workspace timezone defaults to `Africa/Cairo` and Arabic (`ar`) + English (`en`) are supported from day one.
- **UI verification boundary**: `001-auth-workspace` verifies keyboard navigation, RTL/LTR switching, responsive mobile/desktop classes, and all form/route states via component test suites; full multi-browser viewport E2E suites arrive with the Unified Inbox (`009`) milestone.
