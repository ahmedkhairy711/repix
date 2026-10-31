---
description: 'Task list for 001-auth-workspace (Authentication & Workspace)'
---

# Tasks: Authentication & Workspace

**Input**: Design documents from `/specs/001-auth-workspace/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/http-api.md](./contracts/http-api.md), [contracts/ui-routes.md](./contracts/ui-routes.md)

**Tests**: Included across all phases — mandated by Repix Constitution Principles I (cross-tenant negative tests) and VIII (API validation/authz, session/security paths, and UI state/RTL tests).

**Organization**: Tasks are grouped by user story (`US1`–`US4`) so each increment can be built, verified, and demonstrated independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Parallelizable (touches independent files with no unmet dependencies)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`, `[US4]`) on story phases
- Exact workspace file paths are included in every task

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Install approved `F01` dependencies, environment validation, and shared wire contracts.

- [x] T001 Install `@prisma/client@^7.10.1`, `@prisma/adapter-pg@^7.10.1`, `pg@^8.23.1`, `@types/pg`, `prisma@^7.10.1`, `@nestjs/throttler@^6.7.1`, `@nestjs/swagger@^12.0.5`, `class-validator@^0.15.1`, `class-transformer@^0.5.1`, `cookie-parser@^1.4.7`, `@types/cookie-parser`, `nestjs-pino@^5.3.1`, and `pino-http@^11.0.0` in `apps/api/package.json` (plus `prisma:generate` and `prisma:migrate` scripts) and `react-router@^7.18.5` in `apps/web/package.json`, updating `pnpm-workspace.yaml` and `pnpm-lock.yaml`
- [x] T002 [P] Extend boot-time environment validation (`DATABASE_URL` required `postgres://`/`postgresql://` string, `SESSION_COOKIE_NAME` default `'repix_session'`, `SESSION_TTL_DAYS` integer `1..90` default `30`, `PASSWORD_RESET_TTL_MINUTES` integer `5..120` default `60`, `WEB_APP_URL` default `'http://localhost:5173'`) with unit tests in `apps/api/src/config/env.validation.ts`, `apps/api/src/config/env.validation.spec.ts`, and `apps/api/.env.example`
- [x] T003 [P] Define shared auth and workspace contracts (`LanguageCode` `'ar' | 'en'`, `AuthErrorCode` constants, `AuthUserDto`, `WorkspaceSummaryDto`, `SessionStateDto`, and request payload types) in `packages/contracts/src/auth.ts` and re-export from `packages/contracts/src/index.ts`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core database schema, cryptographic primitives, security/CSRF/tenant guards, structured redacted logging, audit persistence, and bilingual frontend primitives that MUST complete before user story work.

**⚠️ CRITICAL**: No user story work begins until Phase 2 is complete.

- [x] T004 Author PostgreSQL schema with exact constraints (`users`: `email VARCHAR(255) UNIQUE NOT NULL`, `full_name VARCHAR(120) NOT NULL`, `password_hash VARCHAR(255) NOT NULL`, `preferred_language LanguageCode ar|en default ar`, `status AccountStatus active|suspended default active`; `tenants`: `name VARCHAR(120) NOT NULL`, `slug VARCHAR(63) UNIQUE NOT NULL`, `default_language LanguageCode ar|en default ar`, `timezone VARCHAR(64) NOT NULL default "Africa/Cairo"`, `status WorkspaceStatus active|suspended default active`; `tenant_members`: `tenant_id UUID NOT NULL`, `user_id UUID NOT NULL`, `role TenantRole owner|admin|agent NOT NULL`, `status MembershipStatus active|revoked default active`, `@@unique([tenantId, userId])`, `@@index([tenantId, status])`, `@@index([userId, status])`; `sessions`: `user_id UUID NOT NULL`, `active_tenant_id UUID nullable`, `token_hash CHAR(64) UNIQUE NOT NULL`, `ip_address VARCHAR(64) nullable`, `user_agent VARCHAR(512) nullable`, `expires_at TIMESTAMPTZ NOT NULL`, `revoked_at TIMESTAMPTZ nullable`, `@@index([userId, revokedAt])`, `@@index([expiresAt])`; `password_reset_tokens`: `user_id UUID NOT NULL`, `token_hash CHAR(64) UNIQUE NOT NULL`, `expires_at TIMESTAMPTZ NOT NULL`, `consumed_at TIMESTAMPTZ nullable`, `@@index([userId, consumedAt])`; `audit_logs`: `tenant_id UUID nullable`, `actor_user_id UUID nullable`, `action VARCHAR(80) NOT NULL`, `outcome AuditOutcome success|denied|failure NOT NULL`, `target_type VARCHAR(64) nullable`, `target_id VARCHAR(64) nullable`, `request_id VARCHAR(64) nullable`, `metadata JSONB nullable`, `@@index([tenantId, createdAt])`, `@@index([actorUserId, createdAt])`, `@@index([action, createdAt])`) in `apps/api/prisma/schema.prisma` and `apps/api/prisma.config.ts`, and generate the initial SQL migration under `apps/api/prisma/migrations/`
- [x] T005 Implement `PrismaService` and global `PrismaModule` backed by `@prisma/adapter-pg` and `pg.Pool` with lifecycle cleanup in `apps/api/src/common/prisma/prisma.service.ts` and `apps/api/src/common/prisma/prisma.module.ts`
- [x] T006 [P] Implement `scrypt` password hashing (`N=16384, r=8, p=1`, 16-byte salt, 64-byte derived key, `timingSafeEqual`, plus dummy verification helper for constant-work anti-enumeration) and 32-byte base64url + `SHA-256` token helpers with unit tests in `apps/api/src/common/crypto/crypto.util.ts` and `apps/api/src/common/crypto/crypto.util.spec.ts`
- [x] T007 [P] Configure `nestjs-pino` structured logging (`X-Request-Id` correlation + redaction of `req.headers.cookie`, `res.headers["set-cookie"]`, `req.headers.authorization`, `*.password`, `*.newPassword`, `*.token`), global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`), `cookie-parser`, `ApiExceptionFilter` (emitting `@repix/contracts` `ApiErrorBody`), and `CsrfHeaderGuard` (requiring `X-Repix-Client: web` on mutating requests) in `apps/api/src/common/filters/api-exception.filter.ts`, `apps/api/src/common/guards/csrf-header.guard.ts`, `apps/api/src/app.setup.ts`, and `apps/api/src/app.module.ts`
- [x] T008 [P] Configure global `@nestjs/throttler` rate limiting and implement `AuditModule` / `AuditService` (`audit_logs` writer) in `apps/api/src/modules/audit/audit.service.ts`, `apps/api/src/modules/audit/audit.module.ts`, and `apps/api/src/app.module.ts`
- [x] T009 Implement `SessionsService` (`HttpOnly; SameSite=Lax; Path=/api` cookie helper, `SHA-256` lookup, expiry/revocation & `revokeAllForUser`), auth context decorators (`@CurrentUser`, `@CurrentWorkspace`, `@Public`), `SessionAuthGuard`, and `WorkspaceMembershipGuard` (verifying active `tenant_members` + `tenants.status = 'active'` and recording `workspace.access_denied` on `403 TENANT_ACCESS_DENIED`) with unit tests in `apps/api/src/modules/auth/sessions.service.ts`, `apps/api/src/common/decorators/auth.decorators.ts`, `apps/api/src/common/guards/session-auth.guard.ts`, `apps/api/src/common/guards/workspace-membership.guard.ts`, and `apps/api/src/common/guards/workspace-membership.guard.spec.ts`
- [x] T010 [P] Implement typed browser API client (`credentials: 'include'`, `X-Repix-Client: web`, `ApiClientError` wrapping `ApiErrorBody`) and bilingual `LocaleProvider` (`ar` RTL / `en` LTR updating `<html lang dir>`) in `apps/web/src/lib/api-client.ts`, `apps/web/src/lib/i18n/messages.ts`, and `apps/web/src/lib/i18n/locale-provider.tsx`
- [x] T011 [P] Create accessible, token-aligned UI primitives (`Button` `rounded-sm`, `Input` `rounded-xs`, `Label`, `Select`, and `Alert` pairing status icon + text) using logical RTL/LTR Tailwind classes in `apps/web/src/components/ui/button.tsx`, `apps/web/src/components/ui/input.tsx`, `apps/web/src/components/ui/label.tsx`, `apps/web/src/components/ui/select.tsx`, and `apps/web/src/components/ui/alert.tsx`

**Checkpoint**: Database, security guards, redacted logging, audit writer, and bilingual UI foundation are ready.

---

## Phase 3: User Story 1 - Register Account & Create First Business Workspace (Priority: P1) 🎯 MVP

**Goal**: Enable a new business owner to register an account, create their isolated workspace (`Owner` role, `ar`/`en`, `Africa/Cairo` default timezone), and enter the workspace shell in Arabic (RTL) or English (LTR), including resuming workspace setup if registration completed without a workspace.

**Independent Test**: Submit registration + workspace details on `/register` (in both `ar` RTL and `en` LTR), verify `201` session creation, `Owner` role assignment, duplicate-email/slug rejection, and zero-workspace redirect to `/onboarding/workspace`.

### Tests for User Story 1 ⚠️

- [x] T012 [P] [US1] Write Supertest E2E suite for `POST /api/v1/auth/register`, `GET /api/v1/auth/me`, and `POST /api/v1/workspaces` (atomic user + workspace + `Owner` role creation, email case/trim normalization, duplicate email `409 EMAIL_ALREADY_REGISTERED`, duplicate slug `409 WORKSPACE_SLUG_TAKEN`, account-only registration + subsequent workspace creation, validation `400`, rate limit `429`) in `apps/api/test/auth-workspace.e2e-spec.ts`

### Implementation for User Story 1

- [x] T013 [P] [US1] Implement `UsersModule` / `UsersService` (trimmed lowercase `email` max 255 chars, `fullName` 2–120 chars) and `MembershipsModule` / `MembershipsService` (`owner` creation and active memberships lookup) in `apps/api/src/modules/users/users.service.ts`, `apps/api/src/modules/users/users.module.ts`, `apps/api/src/modules/memberships/memberships.service.ts`, and `apps/api/src/modules/memberships/memberships.module.ts`
- [x] T014 [US1] Implement `CreateWorkspaceDto` (`name` 2–120 chars, optional `slug` `^[a-z0-9]+(?:-[a-z0-9]+)*$` max 63 chars with unique slug generator fallback, `defaultLanguage` `'ar' | 'en'`, valid IANA `timezone` default `'Africa/Cairo'`), `TenantsService.createWorkspace` (atomic tenant + `owner` membership + active session workspace update + `workspace.created` audit log), and `POST /api/v1/workspaces` in `apps/api/src/modules/tenants/dto/create-workspace.dto.ts`, `apps/api/src/modules/tenants/tenants.service.ts`, `apps/api/src/modules/tenants/workspaces.controller.ts`, and `apps/api/src/modules/tenants/tenants.module.ts`
- [x] T015 [US1] Implement `RegisterDto` (`fullName` 2–120 chars, `email` max 255 chars, `password` 8–128 chars, `preferredLanguage` `'ar' | 'en'`, optional nested `CreateWorkspaceDto`), transactional `AuthService.register` + `AuthService.getSessionState` (`auth.registered` audit log), and `POST /api/v1/auth/register` + `GET /api/v1/auth/me` (throttled 5/min on register) in `apps/api/src/modules/auth/dto/register.dto.ts`, `apps/api/src/modules/auth/auth.service.ts`, `apps/api/src/modules/auth/auth.controller.ts`, and `apps/api/src/modules/auth/auth.module.ts`
- [x] T016 [US1] Implement `AuthProvider`, route guards (`GuestRoute`, `ProtectedRoute`, `WorkspaceRequiredRoute`), `RegisterPage`, `CreateWorkspacePage`, and initial `WorkspaceShellPage` (loading, validation/server error, disabled in-flight submit, and RTL/LTR toggle preserving typed inputs) with component tests in `apps/web/src/features/auth/auth-provider.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/app/app.tsx`, `apps/web/src/features/auth/register-page.tsx`, `apps/web/src/features/workspace/create-workspace-page.tsx`, `apps/web/src/features/workspace/workspace-shell-page.tsx`, and `apps/web/src/features/auth/register-page.test.tsx`

**Checkpoint**: User Story 1 is complete and independently verifiable (`MVP` onboarding slice).

---

## Phase 4: User Story 2 - Sign In, Persist Session & Sign Out Safely (Priority: P1)

**Goal**: Allow returning users to sign in safely without email enumeration, maintain authenticated state across reloads, and immediately revoke server sessions on sign-out.

**Independent Test**: Sign in via `/login`, reload `/app` to verify session persistence, confirm uniform `401 INVALID_CREDENTIALS` on unknown email vs wrong password, sign out, and confirm `GET /api/v1/auth/me` immediately returns `401`.

### Tests for User Story 2 ⚠️

- [x] T017 [P] [US2] Add Supertest E2E tests for `POST /api/v1/auth/login` and `POST /api/v1/auth/logout` (valid sign-in, non-enumerating `401 INVALID_CREDENTIALS` for unregistered email vs bad password vs suspended account, server-side revocation on logout, missing `X-Repix-Client` CSRF rejection, 10/min rate limit) in `apps/api/test/auth-workspace.e2e-spec.ts`

### Implementation for User Story 2

- [x] T018 [US2] Implement `LoginDto`, timing-safe `AuthService.login` (dummy `scrypt` check on missing/suspended user, `lastSignedInAt` update, `auth.login_succeeded` / `auth.login_failed` audit events), and `AuthService.logout` (server `revoked_at = now()`, cookie clear, `auth.logged_out` audit event) on `POST /api/v1/auth/login` and `POST /api/v1/auth/logout` in `apps/api/src/modules/auth/dto/login.dto.ts`, `apps/api/src/modules/auth/auth.service.ts`, and `apps/api/src/modules/auth/auth.controller.ts`
- [x] T019 [US2] Implement `LoginPage` (generic non-enumerating error alert, rate-limit state, disabled submit while pending, `ar`/`en` switcher) and wire Sign Out action in `WorkspaceShellPage` with component tests in `apps/web/src/features/auth/login-page.tsx`, `apps/web/src/features/workspace/workspace-shell-page.tsx`, and `apps/web/src/features/auth/login-page.test.tsx`

**Checkpoint**: User Stories 1 and 2 work end-to-end with server-revocable sessions.

---

## Phase 5: User Story 3 - Enforce Workspace Isolation & Switch Active Workspace (Priority: P1)

**Goal**: Enforce strict server-side tenant membership boundaries across workspaces (blocking and auditing cross-tenant attempts) and let multi-workspace users switch their active workspace cleanly.

**Independent Test**: Create Workspace A (User 1) and Workspace B (User 2); verify User 1 receives `403 TENANT_ACCESS_DENIED` + `workspace.access_denied` audit log on Workspace B endpoints, while a user belonging to two workspaces switches context cleanly in the UI.

### Tests for User Story 3 ⚠️

- [x] T020 [P] [US3] Add cross-tenant isolation negative E2E tests and multi-workspace switching tests (`SC-002`: User A blocked with `403 TENANT_ACCESS_DENIED` + `workspace.access_denied` row in `audit_logs` on `GET /api/v1/workspaces/:workspaceBId` and `POST /api/v1/workspaces/:workspaceBId/switch`; mid-session revoked membership immediately rejected; multi-workspace owner lists and switches workspaces) in `apps/api/test/auth-workspace.e2e-spec.ts`

### Implementation for User Story 3

- [x] T021 [US3] Implement `GET /api/v1/workspaces`, `GET /api/v1/workspaces/:workspaceId` (`WorkspaceMembershipGuard`), and `POST /api/v1/workspaces/:workspaceId/switch` (`WorkspaceMembershipGuard` + `session.activeTenantId` update + `workspace.switched` audit event) in `apps/api/src/modules/tenants/tenants.service.ts` and `apps/api/src/modules/tenants/workspaces.controller.ts`
- [x] T022 [US3] Implement accessible `WorkspaceSwitcher` menu (active workspace indicator, role badge, switch action, "Create workspace" link, keyboard navigation, RTL/LTR alignment) inside `WorkspaceShellPage` with component tests in `apps/web/src/features/workspace/workspace-switcher.tsx`, `apps/web/src/features/workspace/workspace-shell-page.tsx`, and `apps/web/src/features/workspace/workspace-switcher.test.tsx`

**Checkpoint**: Tenant isolation boundary and multi-workspace switching are proven by automated negative tests.

---

## Phase 6: User Story 4 - Recover Forgotten Password & Revoke Active Sessions (Priority: P2)

**Goal**: Allow users to reset forgotten passwords via a 60-minute single-use link without leaking account existence, automatically revoking all prior sessions upon completion.

**Independent Test**: Request password reset, consume the single-use token to set a new password, verify reuse/expired tokens fail with `400 RESET_TOKEN_INVALID`, verify pre-existing sessions return `401`, and sign in with the new password.

### Tests for User Story 4 ⚠️

- [x] T023 [P] [US4] Add Supertest E2E tests for `POST /api/v1/auth/forgot-password` and `POST /api/v1/auth/reset-password` (uniform `202` for registered vs unregistered email, single-use token consumption within 60 minutes, `400 RESET_TOKEN_INVALID` on replay or expiry, revocation of all prior user sessions `SC-004`, 5/min rate limit) in `apps/api/test/auth-workspace.e2e-spec.ts`

### Implementation for User Story 4

- [x] T024 [P] [US4] Implement injectable `MailSender` port and `LogOutboxMailSender` adapter (test-inspectable outbox in test env, redacted metadata log in dev, zero raw token logging) in `apps/api/src/common/mail/mail-sender.interface.ts`, `apps/api/src/common/mail/log-outbox-mail.sender.ts`, and `apps/api/src/common/mail/mail.module.ts`
- [x] T025 [US4] Implement `ForgotPasswordDto`, `ResetPasswordDto` (`newPassword` 8–128 chars), and transactional `PasswordResetService` (prior unconsumed token invalidation, 60-minute `SHA-256` token storage, atomic `password_hash` update + `consumed_at` + `SessionsService.revokeAllForUser` + `auth.password_reset_*` audit logs) wired to `POST /api/v1/auth/forgot-password` and `POST /api/v1/auth/reset-password` in `apps/api/src/modules/auth/dto/password-reset.dto.ts`, `apps/api/src/modules/auth/password-reset.service.ts`, `apps/api/src/modules/auth/auth.controller.ts`, and `apps/api/src/modules/auth/auth.module.ts`
- [x] T026 [US4] Implement `ForgotPasswordPage` and `ResetPasswordPage` (uniform confirmation state, invalid/expired token recovery prompt, loading/disabled states, `ar` RTL / `en` LTR parity) with component tests in `apps/web/src/features/auth/forgot-password-page.tsx`, `apps/web/src/features/auth/reset-password-page.tsx`, and `apps/web/src/features/auth/password-reset-pages.test.tsx`

**Checkpoint**: All 4 user stories (`US1`–`US4`) are complete and independently verified.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: API documentation, log-redaction proof, CI database service wiring, and full quickstart gate verification.

- [x] T027 [P] Wire `@nestjs/swagger` OpenAPI setup (`/api/docs` in non-production) and annotate auth/workspace controllers & DTOs in `apps/api/src/app.setup.ts`, `apps/api/src/modules/auth/auth.controller.ts`, and `apps/api/src/modules/tenants/workspaces.controller.ts`
- [x] T028 [P] Add automated log-redaction E2E test proving raw passwords, session cookies, and password-reset tokens never appear in Pino output (`FR-002`) in `apps/api/test/log-redaction.e2e-spec.ts`
- [x] T029 [P] Add `postgres:17-alpine` service container and Prisma migration step before `pnpm test:e2e` in `.github/workflows/ci.yml`
- [x] T030 Start local Docker services (`pnpm infra:up`), apply migrations, execute `specs/001-auth-workspace/quickstart.md` checks, and pass `pnpm check` from repository root

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: Starts immediately (`T001` first, then `T002` + `T003` in parallel).
- **Phase 2 (Foundational)**: Depends on Phase 1 — **blocks all user stories** (`T004` → `T005` → `T009`, while `T006`, `T007`, `T008`, `T010`, `T011` run in parallel).
- **Phase 3 (`US1` - P1)**: Depends on Phase 2; establishes initial account + workspace creation.
- **Phase 4 (`US2` - P1)**: Depends on Phase 2 (and shares `AuthService`/`AuthController` created in `US1` when executed sequentially).
- **Phase 5 (`US3` - P1)**: Depends on Phase 2 + `TenantsModule` from `US1`.
- **Phase 6 (`US4` - P2)**: Depends on Phase 2 + `UsersService`/`SessionsService`; independent of `US3`.
- **Phase 7 (Polish)**: Runs after `US1`–`US4` complete.

### Parallel Opportunities

- **Setup**: `T002` (API env validation) and `T003` (`@repix/contracts` auth DTOs) run in parallel.
- **Foundational**: `T006` (crypto), `T007` (Pino/filters/CSRF), `T008` (throttler/audit), `T010` (web API client + i18n), and `T011` (web UI primitives) touch disjoint directories and run in parallel.
- **Per User Story**: Supertest E2E test authoring (`T012`, `T017`, `T020`, `T023`) and backend service work (`T013`, `T024`) can run in parallel with UI component work once contracts (`T003`) are built.

---

## Parallel Example: Foundational Phase (Phase 2)

```bash
# After T004 + T005 (Prisma schema & service), run in parallel across API & Web:
Task T006: "apps/api/src/common/crypto/crypto.util.ts (+ spec)"
Task T007: "apps/api/src/common/filters/api-exception.filter.ts + csrf-header.guard.ts"
Task T008: "apps/api/src/modules/audit/audit.service.ts"
Task T010: "apps/web/src/lib/api-client.ts + apps/web/src/lib/i18n/*"
Task T011: "apps/web/src/components/ui/*"
```

---

## Implementation Strategy

### Incremental Delivery

1. **Phase 1 + Phase 2**: Database, crypto, session/tenant guards, redacted logging, and bilingual UI primitives.
2. **Phase 3 (`US1`)**: Ship MVP registration + workspace creation (`Owner` role) + RTL/LTR shell.
3. **Phase 4 (`US2`)**: Add timing-safe sign-in + immediate server-side sign-out.
4. **Phase 5 (`US3`)**: Prove cross-tenant isolation via negative E2E tests + ship workspace switcher.
5. **Phase 6 (`US4`)**: Add 60-minute single-use password reset + bulk session revocation.
6. **Phase 7**: OpenAPI docs, log-redaction proof, CI PostgreSQL wiring, and full `pnpm check`.
