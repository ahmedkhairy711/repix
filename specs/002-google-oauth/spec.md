# Feature Specification: Google Sign-In Authentication & Workspace Onboarding

**Feature Branch**: `[002-google-oauth]`

**Created**: 2026-11-01

**Status**: Approved

**Input**: User description: "Replace Email/Password authentication forms with Sign in with Google OAuth only so users sign in and onboard into isolated business workspaces with one-click verified Google identity."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - First-Time Business Owner Sign-Up via Google & Workspace Creation (Priority: P1)

A new business owner visits Repix, clicks "Continue with Google" in Arabic (RTL) or English (LTR), approves access with their verified Google account, and—because they do not yet belong to any business workspace—is guided directly to create their isolated business workspace with Owner permissions.

**Why this priority**: Eliminates password creation, forgotten passwords, and unverified email friction on day one while preserving strict multi-tenant workspace creation and ownership.

**Independent Test**: Can be tested end-to-end by completing the Google sign-in handshake with a brand-new verified Google identity, confirming automatic account creation and redirection to `/onboarding/workspace`, creating a workspace, and landing in `/app` as `Owner`.

**Acceptance Scenarios**:

1. **Given** an unauthenticated visitor on `/login`, **When** they select "Continue with Google" and approve consent with a verified Google account that has never used Repix, **Then** Repix creates their user profile, establishes an authenticated session, and directs them to `/onboarding/workspace` while preserving their chosen UI language (`ar` or `en`).
2. **Given** a newly authenticated Google user on `/onboarding/workspace`, **When** they submit their business workspace name, optional URL identifier, default language, and timezone, **Then** Repix creates an isolated workspace, assigns them the `Owner` role, activates that workspace on their session, and navigates them to `/app`.
3. **Given** an unauthenticated visitor following a legacy bookmark to `/register`, `/forgot-password`, or `/reset-password`, **When** the page loads, **Then** Repix redirects them cleanly to `/login` where Google Sign-In is presented without broken screens or dead password forms.

---

### User Story 2 - Returning Member One-Click Sign-In & Safe Cancellation/Failure Recovery (Priority: P1)

A returning business owner or team member signs back into Repix with one click using Google and lands directly in their active business workspace; if they cancel the Google consent prompt or an authentication check fails, they return safely to `/login` with a clear, actionable message.

**Why this priority**: Returning daily access to the inbox and graceful handling of cancelled or tampered sign-in attempts are essential for operational reliability and security.

**Independent Test**: Can be tested independently by signing in with an existing Google-linked user who already owns or belongs to a workspace, verifying immediate arrival at `/app` with tenant isolation intact, signing out, and testing cancelled/invalid callback parameters.

**Acceptance Scenarios**:

1. **Given** a returning user whose Google identity is linked to an active Repix user with at least one active workspace membership, **When** they complete "Continue with Google", **Then** Repix restores an authenticated session scoped to an active workspace and redirects directly to `/app`.
2. **Given** a user who cancels the Google consent screen, **When** Google redirects back to Repix, **Then** no session is created and the user sees a calm, localized cancellation notice on `/login` with the ability to try again.
3. **Given** a callback request with a missing, expired, replayed, or mismatched security state, or an unverified Google email address, **When** Repix processes the callback, **Then** Repix rejects the sign-in, records an audit event without exposing sensitive tokens, and returns the visitor to `/login` with a safe error alert.
4. **Given** an authenticated user inside `/app`, **When** they click "Sign out", **Then** their Repix session is immediately revoked and they return to `/login`.

---

### User Story 3 - Safe Account Linking & Multi-Workspace Isolation Continuity (Priority: P2)

An existing active Repix user whose verified email matches their Google account transitions seamlessly to Google Sign-In without losing their workspace memberships, while cross-tenant isolation and workspace switching continue to enforce strict membership boundaries.

**Why this priority**: Preserves continuity for pre-existing pilot accounts and guarantees that replacing the authentication method never weakens tenant isolation.

**Independent Test**: Can be tested by pre-seeding an active user + two tenants (Tenant A owned by User A, Tenant B owned by User B), signing in as User A via Google with matching verified email, confirming automatic identity linking to User A's existing workspace, and verifying `403` rejection when attempting to switch to Tenant B.

**Acceptance Scenarios**:

1. **Given** an existing active Repix user account with email `owner@clinic.eg` and no linked Google identity yet, **When** the user completes Google Sign-In with a Google account whose `email` is `owner@clinic.eg` and `email_verified` is `true`, **Then** Repix links the Google identity to that existing user and preserves all of their workspace memberships.
2. **Given** a disabled Repix user account, **When** that user attempts to sign in with Google, **Then** Repix denies session creation and displays an account-disabled error on `/login`.
3. **Given** two Google-authenticated users belonging to separate workspaces (Workspace A and Workspace B), **When** User A attempts to activate or access Workspace B, **Then** Repix denies the request (`403`) and keeps User A's session scoped strictly to Workspace A.

---

### Edge Cases

- **Unverified Google email**: If Google returns an identity with `email_verified = false`, Repix MUST refuse sign-in and MUST NEVER auto-link an existing account by email.
- **Email change on Google Workspace**: Once a Google identity is linked via its immutable provider subject identifier, subsequent sign-ins match by that immutable identifier even if the user's primary display name or avatar changes.
- **Replay or CSRF on callback**: Reusing an authorization callback URL or initiating a callback without a matching browser-bound state verification token MUST fail immediately (`oauth_failed`) and never issue a session.
- **Missing OAuth configuration in local development**: If a developer clicks "Continue with Google" before configuring Google OAuth credentials locally, Repix returns cleanly to `/login` with a clear configuration message rather than an unhandled server crash.
- **Bilingual RTL/LTR continuity**: Selecting Arabic (`ar`) on `/login` before clicking "Continue with Google" preserves RTL layout and sets `ar` as the preferred language for newly created accounts.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: System MUST present "Continue with Google" as the sole authentication method on `/login` and remove Email/Password sign-in, registration, forgot-password, and reset-password forms and endpoints.
- **FR-002**: System MUST redirect legacy authentication routes (`/register`, `/forgot-password`, `/reset-password`) cleanly to `/login`.
- **FR-003**: System MUST initiate Google authentication using an industry-standard authorization handshake bound to the initiating browser via a cryptographically random anti-forgery state value and proof-key verification, expiring within 10 minutes and usable at most once.
- **FR-004**: System MUST verify with Google that the authenticated identity has a verified email address (`email_verified = true`) before creating, linking, or signing in any Repix user.
- **FR-005**: System MUST match returning users by their immutable Google account identifier first, or link to an existing active user with the same normalized verified email if not yet linked, or create a new passwordless user profile when no matching user exists.
- **FR-006**: System MUST reject sign-in attempts for disabled user accounts without issuing a session.
- **FR-007**: Upon successful Google authentication, System MUST create a server-backed revocable session cookie and redirect users with at least one active workspace membership to `/app`, and users with zero workspace memberships to `/onboarding/workspace`.
- **FR-008**: System MUST retain authenticated workspace creation, active workspace switching, session inspection, and session revocation with full cross-site request protection and tenant-membership enforcement.
- **FR-009**: System MUST record structured audit events for Google registration, Google sign-in, failed/rejected Google callbacks, sign-out, workspace creation, and workspace switching, while redacting authorization codes, provider tokens, state secrets, and session cookies from all logs.
- **FR-010**: All authentication and workspace onboarding screens MUST support first-class Arabic (`RTL`) and English (`LTR`), light and dark themes, keyboard navigation, and accessible loading/error/cancelled states.

### Key Entities

- **User**: Platform person record (`email`, `fullName`, optional `avatarUrl`, `emailVerifiedAt`, `preferredLanguage`, `status`, nullable `passwordHash` for passwordless Google accounts).
- **External Identity (`OAuthAccount`)**: Links a `User` to an external identity provider (`provider = 'google'`, immutable `providerAccountId`, `email`, timestamps), enforcing uniqueness per `(provider, providerAccountId)` and `(userId, provider)`.
- **Session**: Server-backed revocable session bound to `userId` and nullable `activeTenantId`.
- **Tenant (Workspace) & TenantMembership**: Isolated business workspace (`tenant_id` root) and user role assignment (`owner`, `admin`, `agent`).
- **AuditLog**: Security and workspace lifecycle trail without raw tokens or secrets.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A new business owner with a Google account can sign in and finish creating their isolated workspace in under 45 seconds without typing or managing any password.
- **SC-002**: Returning workspace members reach `/app` in a single "Continue with Google" flow with 0 password-recovery support requests.
- **SC-003**: 100% of forged, replayed, state-mismatched, or unverified-email callback attempts are rejected with 0 unauthorized sessions issued.
- **SC-004**: 100% of cross-tenant workspace switch attempts by non-members are denied (`403`) in automated integration tests, and 0 tokens/codes/cookies appear in application logs.
- **SC-005**: Legacy routes (`/register`, `/forgot-password`, `/reset-password`) resolve cleanly to `/login` with 0 broken links, and Arabic (`RTL`) + English (`LTR`) pass automated UI tests.

## Assumptions

- Target Repix business owners and team members sign in using a Google account (Gmail or Google Workspace with custom business domain).
- Official Meta channel connections (`WhatsApp Business Cloud API`, `Messenger`) remain workspace-scoped inside `/app` and are decoupled from personal user sign-in identity.
- Existing user records remain compatible by allowing password credentials to be optional rather than performing destructive data removals.
