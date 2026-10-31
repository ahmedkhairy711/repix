# Tasks: Google Sign-In Authentication & Workspace Onboarding

**Input**: Design documents from `/specs/002-google-oauth/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/http-api.md`, `contracts/ui-routes.md`, `quickstart.md`

**Tests**: Required by Repix Constitution §VIII (unit, Supertest HTTP + cross-tenant negative E2E, URL query log redaction, and bilingual RTL/LTR UI tests).

**Organization**: Tasks are grouped by user story (`US1`, `US2`, `US3`) to enable independent implementation and verification.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Maps task to `US1`, `US2`, or `US3` from `spec.md`

---

## Phase 1: Setup (Shared Contracts & Environment Configuration)

**Purpose**: Align shared TypeScript contracts and environment validation for Google OAuth 2.0.

- [x] T001 Update Google-only auth contracts (`OAuthLoginErrorCode`, optional `avatarUrl?: string | null` on `AuthenticatedUserDto`, removal of legacy password DTOs) in `packages/contracts/src/auth.ts`
- [x] T002 [P] Add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_CALLBACK_URL` validation and example documentation in `apps/api/src/config/env.validation.ts`, `apps/api/src/config/env.validation.spec.ts`, and `apps/api/.env.example`

---

## Phase 2: Foundational (Database Migration, PKCE/State Crypto & Log Redaction)

**Purpose**: Core database schema, cryptographic state/PKCE primitives, Google provider port, and Pino query redaction required before user stories.

- [x] T003 Update `apps/api/prisma/schema.prisma` (`OAuthProvider` enum with `google`; `User.passwordHash` nullable `String? @db.VarChar(255)`, `User.avatarUrl` `String? @db.VarChar(2048)`, `User.emailVerifiedAt` `DateTime? @db.Timestamptz`; `OAuthAccount` table `oauth_accounts` with `providerAccountId` `String @db.VarChar(255)`, `email` `String @db.VarChar(320)`, `@@unique([provider, providerAccountId])`, `@@unique([userId, provider])`, `@@index([userId])`) and generate additive Prisma migration in `apps/api/prisma/migrations/`
- [x] T004 [P] Add PKCE `S256` challenge generator and timing-safe HMAC-SHA256 OAuth state cookie sign/verify helpers + unit tests in `apps/api/src/common/crypto/crypto.util.ts` and `apps/api/src/common/crypto/crypto.util.spec.ts`
- [x] T005 [P] Sanitize `code`, `state`, and `token` query parameters in structured HTTP request logs in `apps/api/src/common/logging/pino-config.ts`
- [x] T006 [P] Create `GoogleOAuthClient` port (`GOOGLE_OAUTH_CLIENT`) and native `fetch` `HttpGoogleOAuthClient` adapter in `apps/api/src/modules/auth/google/google-oauth.client.ts`

**Checkpoint**: Schema migrated, PKCE/HMAC primitives tested, query redaction active, and Google provider port ready.

---

## Phase 3: User Story 1 - First-Time Business Owner Sign-Up via Google & Workspace Creation (Priority: P1) 🎯 MVP

**Goal**: Enable brand-new business owners to authenticate via "Continue with Google", land on `/onboarding/workspace` with their chosen UI language (`ar` or `en`), create an isolated workspace with `Owner` permissions, and retire legacy Email/Password endpoints and forms.

**Independent Test**: Initiate `GET /api/v1/auth/google/start?lang=ar`, complete `GET /api/v1/auth/google/callback` with a new verified Google profile, verify `302` redirect to `/onboarding/workspace` + `repix_session` cookie, create a workspace via `POST /api/v1/workspaces`, and confirm `Owner` session in `/app`.

### Implementation & Tests for User Story 1

- [x] T007 [US1] Update `UsersService` to resolve users by `(provider, providerAccountId)`, create passwordless Google users (`passwordHash: null`, `emailVerifiedAt`), and expose `avatarUrl` in `apps/api/src/modules/users/users.service.ts`
- [x] T008 [US1] Refactor `AuthService`, `AuthController`, and `AuthModule` to implement `GET /api/v1/auth/google/start` and `GET /api/v1/auth/google/callback`, remove legacy password endpoints/DTOs/mail wiring, and audit `auth.google_register` in `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/auth/auth.controller.ts`, and `apps/api/src/modules/auth/auth.module.ts`
- [x] T009 [P] [US1] Update `authApi`, `AuthProvider`, localized strings (`en` + `ar`), and legacy route redirects (`/register`, `/forgot-password`, `/reset-password` → `/login`) in `apps/web/src/features/auth/auth-api.ts`, `apps/web/src/features/auth/auth-provider.tsx`, `apps/web/src/lib/i18n/messages.ts`, and `apps/web/src/app/router.tsx`
- [x] T010 [US1] Redesign `LoginPage` around one-click "Continue with Google" CTA (with official Google `G` vector mark, loading state, and bilingual reassurance copy) and retire unused password page files in `apps/web/src/features/auth/login-page.tsx`
- [x] T011 [P] [US1] Add workspace onboarding & legacy route redirect component tests in `apps/web/src/features/workspace/create-workspace-page.test.tsx` and update `apps/web/src/app/app.test.tsx`

**Checkpoint**: User Story 1 complete — new Google users sign up passwordlessly and create isolated workspaces.

---

## Phase 4: User Story 2 - Returning Member One-Click Sign-In & Safe Cancellation/Failure Recovery (Priority: P1)

**Goal**: Sign returning workspace members directly into `/app` on one click, and handle cancelled consent, tampered/expired/replayed state cookies, unverified Google emails, or missing local config safely with localized `/login?error=...` alerts and audit logs.

**Independent Test**: Complete Google callback for an existing workspace member (`302` → `/app`), test `?error=access_denied` (`oauth_cancelled`), tampered/replayed state (`oauth_failed`), and `emailVerified: false` (`unverified_email`), and verify localized UI alerts + sign-out revocation.

### Implementation & Tests for User Story 2

- [x] T012 [US2] Implement callback error branches (`oauth_cancelled`, `oauth_failed`, `unverified_email`, `oauth_not_configured`), single-use `repix_oauth_state` cookie clearing, `auth.google_login` / `auth.google_callback_rejected` auditing, and unit tests in `apps/api/src/modules/auth/auth.service.ts` and `apps/api/src/modules/auth/auth.service.spec.ts`
- [x] T013 [P] [US2] Render Google `avatarUrl` (with initials fallback) in `WorkspaceShellPage` (`apps/web/src/features/workspace/workspace-shell-page.tsx`) and localized `?error=` banners + sign-out flow tests in `apps/web/src/features/auth/login-page.tsx` and `apps/web/src/features/auth/login-page.test.tsx`

**Checkpoint**: User Stories 1 and 2 complete — returning sign-in, cancellation/error recovery, and sign-out all verified.

---

## Phase 5: User Story 3 - Safe Account Linking & Multi-Workspace Isolation Continuity (Priority: P2)

**Goal**: Automatically link pre-existing active Repix users by verified email on first Google sign-in, block disabled users (`account_disabled`), and guarantee cross-tenant `403` isolation and zero secret leakage in logs.

**Independent Test**: Pre-seed User A (Workspace A) and User B (Workspace B), complete Google Sign-In for User A by matching verified email, verify `OAuthAccount` link + preserved membership, confirm `403` when User A attempts to switch to Workspace B, confirm disabled user rejection, and verify `?code=` / `?state=` redaction in Pino HTTP logs.

### Implementation & Tests for User Story 3

- [x] T014 [US3] Implement verified-email account linking transaction and `disabled` user rejection (`account_disabled`) in `apps/api/src/modules/users/users.service.ts` and `apps/api/src/modules/auth/auth.service.ts`
- [x] T015 [US3] Replace password E2E scenarios with comprehensive Google OAuth + PKCE + state replay + account linking + disabled user + cross-tenant `403` negative Supertest E2E suite in `apps/api/test/auth-workspace.e2e-spec.ts`
- [x] T016 [P] [US3] Verify OAuth callback `?code` / `?state` query parameters and session cookies are redacted from Pino HTTP logs in `apps/api/test/log-redaction.e2e-spec.ts`

**Checkpoint**: All 3 user stories complete with full security, account linking, and cross-tenant isolation coverage.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Remove retired password-only artifacts, verify documentation, and pass the full monorepo CI gate.

- [x] T017 Remove unused password-reset service/DTOs (`apps/api/src/modules/auth/password-reset.service.ts`, `apps/api/src/modules/auth/dto/login.dto.ts`, `apps/api/src/modules/auth/dto/register.dto.ts`, `apps/api/src/modules/auth/dto/password-reset.dto.ts`) and retired web password pages (`apps/web/src/features/auth/register-page.tsx`, `apps/web/src/features/auth/register-page.test.tsx`, `apps/web/src/features/auth/forgot-password-page.tsx`, `apps/web/src/features/auth/reset-password-page.tsx`)
- [x] T018 Run full verification gate (`pnpm format && pnpm check`) across `@repix/contracts`, `@repix/api`, and `@repix/web`

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)** → **Phase 3 (US1)** → **Phase 4 (US2)** → **Phase 5 (US3)** → **Phase 6 (Polish)**.
- Tasks marked `[P]` touch disjoint files and can execute in parallel within their phase.
