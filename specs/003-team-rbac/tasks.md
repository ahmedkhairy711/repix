# Tasks: Tenant Membership, Team Invitations & Role-Based Access Control

**Input**: Design documents from `/specs/003-team-rbac/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/http-api.md`, `contracts/ui-routes.md`, `quickstart.md`

**Tests**: Required by Repix Constitution §VIII (unit tests for guards/hierarchy/crypto, Supertest HTTP + cross-tenant & role-matrix E2E tests, log redaction tests, and bilingual RTL/LTR UI tests).

**Organization**: Tasks are grouped by user story (`US1`, `US2`, `US3`) to enable independent implementation and verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Maps task to `US1`, `US2`, or `US3` from `spec.md`

---

## Phase 1: Setup (Shared Contracts)

**Purpose**: Define shared DTOs, enums, and error codes across `@repix/contracts`.

- [x] T001 Extend `AuthErrorCode` (`INSUFFICIENT_ROLE`, `MEMBER_ALREADY_ACTIVE`, `LAST_WORKSPACE_OWNER`, `MEMBER_NOT_FOUND`, `INVITATION_NOT_FOUND`, `INVITATION_EXPIRED_OR_INACTIVE`, `INVITATION_EMAIL_MISMATCH`) in `packages/contracts/src/auth.ts`
- [x] T002 Create shared team & invitation contracts (`InvitationStatus`, `WorkspaceMemberDto`, `WorkspaceMemberListResponseDto`, `UpdateWorkspaceMemberRoleInput`, `CreateWorkspaceInvitationInput`, `WorkspaceInvitationDto`, `CreatedWorkspaceInvitationDto`, `WorkspaceInvitationListResponseDto`, `PendingUserInvitationDto`, `PendingUserInvitationListResponseDto`, `AcceptInvitationByTokenInput`) in `packages/contracts/src/memberships.ts` and re-export in `packages/contracts/src/index.ts`

---

## Phase 2: Foundational (Database Migration, RBAC Guard, Mail Port & Log Redaction)

**Purpose**: Core database schema, declarative role guard, mail port, OAuth `returnTo`, and log sanitization required before user stories.

- [x] T003 Update `apps/api/prisma/schema.prisma` (`InvitationStatus` enum mapped to `invitation_status` with `pending | accepted | revoked`; `WorkspaceInvitation` mapped to `workspace_invitations` with `tenantId` `@db.Uuid`, `email` `@db.VarChar(255)`, `role: TenantRole`, `tokenHash` `@unique @db.Char(64)`, `status: InvitationStatus @default(pending)`, `invitedByUserId` `@db.Uuid`, `acceptedByUserId` `String? @db.Uuid`, `expiresAt` `@db.Timestamptz(6)`, `acceptedAt` `DateTime? @db.Timestamptz(6)`, `revokedAt` `DateTime? @db.Timestamptz(6)`, `@@index([tenantId, status, expiresAt])`, `@@index([email, status, expiresAt])`) and apply additive Prisma migration in `apps/api/prisma/migrations/`
- [x] T004 [P] Add team & RBAC `AuditAction` constants (`workspace.role_denied`, `member.invited`, `member.invitation_revoked`, `member.invitation_accepted`, `member.invitation_rejected`, `member.role_updated`, `member.revoked`) in `apps/api/src/modules/audit/audit.service.ts`
- [x] T005 [P] Create `@Roles(...roles: TenantRole[])` decorator in `apps/api/src/common/decorators/roles.decorator.ts` and `WorkspaceRoleGuard` (returns `403 INSUFFICIENT_ROLE` + audits `workspace.role_denied`) with unit tests in `apps/api/src/common/guards/workspace-role.guard.ts` and `apps/api/src/common/guards/workspace-role.guard.spec.ts`
- [x] T006 [P] Update `MailSender` port and `LogOutboxMailSender` adapter to support `sendWorkspaceInvitationEmail(payload: WorkspaceInvitationMailPayload)` without logging raw tokens in `apps/api/src/common/mail/mail-sender.interface.ts` and `apps/api/src/common/mail/log-outbox-mail.sender.ts`
- [x] T007 [P] Support validated same-origin relative `returnTo` in `signOAuthStateCookie` / `verifyOAuthStateCookie` (`apps/api/src/common/crypto/crypto.util.ts`, `apps/api/src/common/crypto/crypto.util.spec.ts`), `AuthService` / `AuthController` (`apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/auth/auth.controller.ts`), and recursively sanitize nested URL query values (`returnTo`) in `apps/api/src/common/logging/pino-config.ts`

**Checkpoint**: Database migrated, `@Roles` + `WorkspaceRoleGuard` unit-tested, mail port ready, and OAuth `returnTo` + log sanitization verified.

---

## Phase 3: User Story 1 - Invite Teammates & Join a Workspace via Verified Google Identity (Priority: P1) 🎯 MVP

**Goal**: Enable `Owner` and `Admin` members to invite teammates by Google email (getting both outbound mail dispatch and a one-time shareable link) and enable invitees signing in with Google to accept in 1 click via `/invitations/accept?token=...` or `/onboarding/workspace`.

**Independent Test**: Invite `sara@clinic.eg` as `Agent` from Workspace A, sign in as `sara@clinic.eg` via Google, accept via token or pending invite prompt, and verify active `Agent` membership in Workspace A.

### Implementation & Tests for User Story 1

- [x] T008 [P] [US1] Create request validation DTOs (`CreateWorkspaceInvitationDto`, `UpdateWorkspaceMemberRoleDto`, `AcceptInvitationDto`) in `apps/api/src/modules/memberships/dto/memberships.dto.ts`
- [x] T009 [US1] Implement invitation lifecycle methods (`createInvitation`, `listPendingWorkspaceInvitations`, `listMyPendingInvitations`, `acceptInvitationByToken`, `acceptInvitationById`) with superseding pending-invite handling, `MEMBER_ALREADY_ACTIVE` check, email-match verification (`INVITATION_EMAIL_MISMATCH`), reactivating previously `revoked` memberships, session switching, and audit logging in `apps/api/src/modules/memberships/memberships.service.ts`
- [x] T010 [US1] Create `InvitationsController` (`/api/v1/invitations/mine`, `/api/v1/invitations/accept`, `/api/v1/invitations/:invitationId/accept`) in `apps/api/src/modules/memberships/invitations.controller.ts`
- [x] T011 [P] [US1] Add optional `returnTo` support to `authApi` / `AuthProvider` (`apps/web/src/features/auth/auth-api.ts`, `apps/web/src/features/auth/auth-provider.tsx`) and create typed `teamApi` client in `apps/web/src/features/team/team-api.ts`
- [x] T012 [US1] Create `AcceptInvitationPage` (`/invitations/accept?token=...`) and enhance `CreateWorkspacePage` (`/onboarding/workspace`) with 1-click pending workspace invitation cards in `apps/web/src/features/team/accept-invitation-page.tsx` and `apps/web/src/features/workspace/create-workspace-page.tsx`

**Checkpoint**: User Story 1 complete — Owners/Admins can invite teammates and Google-verified invitees can join in 1 click via link or onboarding prompt.

---

## Phase 4: User Story 2 - Manage Workspace Roster, Roles, Revocations & Last-Owner Safety (Priority: P1)

**Goal**: Deliver active roster listing, role updates, pending-invite revocation, member access revocation with immediate session de-scoping, last-owner protection (`LAST_WORKSPACE_OWNER`), and the bilingual **Team & Roles** (`/app/team`) UI inside the shared workspace shell.

**Independent Test**: List members in `/app/team` (`ar` RTL and `en` LTR), update `Agent` → `Admin`, block demoting/revoking the sole `Owner`, revoke an `Agent` and confirm immediate session de-scoping.

### Implementation & Tests for User Story 2

- [x] T013 [US2] Implement `listWorkspaceMembers`, `updateMemberRole`, `revokeMember` (with transactional `LAST_WORKSPACE_OWNER` protection and immediate active-session de-scoping), and `revokeWorkspaceInvitation` + unit tests in `apps/api/src/modules/memberships/memberships.service.ts` and `apps/api/src/modules/memberships/memberships.service.spec.ts`
- [x] T014 [US2] Create `WorkspaceMembersController` (`/api/v1/workspaces/:workspaceId/members` and `/api/v1/workspaces/:workspaceId/invitations`) and wire controllers/providers in `apps/api/src/modules/memberships/workspace-members.controller.ts` and `apps/api/src/modules/memberships/memberships.module.ts`
- [x] T015 [P] [US2] Add bilingual (`en` + `ar`) team, role, and invitation messages in `apps/web/src/lib/i18n/messages.ts`
- [x] T016 [US2] Extract shared `WorkspaceLayout` (activating live sidebar + mobile navigation between `/app` Overview and `/app/team` Team & Roles, using `<RepixLogo />` vector SVG only) in `apps/web/src/features/workspace/workspace-shell-page.tsx`, build `TeamPage` in `apps/web/src/features/team/team-page.tsx`, and wire routes in `apps/web/src/app/router.tsx`
- [x] T017 [P] [US2] Create frontend component tests covering `Owner`, `Admin`, and `Agent` (read-only) views on `/app/team`, one-time invite link display, `/invitations/accept`, `/onboarding/workspace` pending invites, and Arabic RTL rendering in `apps/web/src/features/team/team-page.test.tsx`

**Checkpoint**: User Stories 1 and 2 complete — full roster, role management, revocation, and bilingual `/app/team` UI operational.

---

## Phase 5: User Story 3 - Enforce Role Hierarchy & Cross-Tenant Boundaries Everywhere (Priority: P1)

**Goal**: Prove end-to-end enforcement of the `Owner / Admin / Agent` role matrix, cross-tenant `403` isolation, immediate session de-scoping, audit logging, and invitation token log redaction.

**Independent Test**: Run Supertest E2E suite testing `Owner` vs `Admin` vs `Agent` permissions, cross-tenant Workspace B → Workspace A denials, email-mismatch invitation rejection, last-owner protection, session de-scoping, and Pino token redaction.

### Implementation & Tests for User Story 3

- [x] T018 [US3] Create comprehensive Supertest E2E suite covering invitation lifecycle, `Owner`/`Admin`/`Agent` role matrix, `LAST_WORKSPACE_OWNER`, immediate session de-scoping on revocation, cross-tenant `403 TENANT_ACCESS_DENIED`, `INVITATION_EMAIL_MISMATCH`, and `AuditLog` verification in `apps/api/test/team-rbac.e2e-spec.ts`
- [x] T019 [P] [US3] Extend log redaction E2E suite to verify raw invitation tokens and `returnTo` query tokens never appear in structured Pino logs in `apps/api/test/log-redaction.e2e-spec.ts`

**Checkpoint**: All 3 user stories complete with full RBAC, cross-tenant negative E2E, and log redaction coverage.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Run full CI verification gate across all packages.

- [x] T020 Run full verification gate (`pnpm format && pnpm check`) across `@repix/contracts`, `@repix/api`, and `@repix/web`

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)** → **Phase 3 (US1)** → **Phase 4 (US2)** → **Phase 5 (US3)** → **Phase 6 (Polish)**.
- Tasks marked `[P]` touch disjoint files and can execute in parallel within their phase.
