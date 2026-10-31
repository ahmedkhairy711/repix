# Phase 0 Research: Authentication & Workspace (`001-auth-workspace`)

## R1 — Database Engine & Prisma Setup

- **Decision**: Use **PostgreSQL 17** (`postgres:17-alpine` via `docker-compose.yml` locally) with **Prisma `7.10.1`** (`prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`).
- **Rationale**:
  - `@prisma/client@7.10.1` is the latest stable release (avoiding `8.0.0-rc.*` pre-releases) and supports native ESM (`moduleResolution: "nodenext"`) in NestJS 12 via `@prisma/adapter-pg`.
  - PostgreSQL ACID transactions guarantee atomic `user + tenant + owner membership + session` creation (`FR-009`) and atomic `password update + token consumption + all-session revocation` (`FR-007`).
- **Alternatives considered**:
  - _Prisma 8 RC_: Rejected for MVP foundation due to release-candidate churn.
  - _TypeORM / Drizzle_: Rejected because Execution Plan §6 standardizes on Prisma across all Repix modules.

## R2 — Session Architecture & CSRF Protection

- **Decision**: Use **server-side opaque sessions** backed by PostgreSQL `sessions` table and delivered via an `HttpOnly; SameSite=Lax; Path=/api; Secure (in production)` cookie (`repix_session`), paired with a custom request header check (`X-Repix-Client: web`) and `Origin` check on state-changing cookie-authenticated endpoints.
- **Rationale**:
  - Generates 32 cryptographically random bytes (`node:crypto.randomBytes(32).toString('base64url')`); only `SHA-256(token)` is persisted in `sessions.token_hash`, so a database read leak cannot hijack live sessions.
  - Directly satisfies `FR-006` (immediate server-side sign-out), `FR-007` (immediate revocation of all user sessions upon password reset), mid-session account suspension / membership revocation checks, and server-authoritative `active_tenant_id` storage without JWT blocklists or `localStorage` XSS exposure.
  - Vite dev proxy (`/api` → `http://localhost:3000`) makes browser requests same-origin in local development, matching production cookie behavior.
- **Alternatives considered**:
  - _Stateless access JWT + refresh token_: Rejected because immediate revocation on sign-out, password reset, or membership removal requires server-side state anyway, adding rotation complexity without benefit in a modular monolith.
  - _Redis-only sessions_: Rejected for `001` so active session durability does not depend on cache eviction; Redis caching can layer on top later if read throughput requires it.

## R3 — Password Hashing & Enumeration Resistance

- **Decision**: Hash passwords with Node 24 built-in **`node:crypto.scrypt`** (`N = 16384`, `r = 8`, `p = 1`, 16-byte random salt, 64-byte key, verified via `timingSafeEqual`), and run a precomputed dummy `scrypt` verification when a sign-in email does not exist.
- **Rationale**:
  - Memory-hard KDF recommended by OWASP, ships inside Node 24 stdlib with zero native C++/Rust addon postinstall scripts (preserving our `pnpm-workspace.yaml` `onlyBuiltDependencies` supply-chain policy), and prevents both message-based and coarse timing-based email enumeration (`FR-004`, `SC-003`).
- **Alternatives considered**:
  - _`argon2` / `bcrypt` npm native addons_: Rejected to avoid native binary build/postinstall surface when `node:crypto.scrypt` provides strong memory-hard security natively.

## R4 — Password Recovery Token & Mail Delivery Port

- **Decision**: Issue single-use 32-byte random reset tokens (`SHA-256` hash stored in `password_reset_tokens`, `expires_at = now + 60m`, `consumed_at`), invalidate any prior unconsumed tokens for that user on new request, and dispatch reset emails through a pluggable `MailSender` interface (`LogOutboxMailSender` in local dev/test; transactional email adapter in staging/prod) without ever logging raw reset tokens in production logs.
- **Rationale**:
  - Satisfies `FR-002`, `FR-004`, and `FR-007` while allowing full deterministic E2E testing in local/CI environments without external SMTP credentials.
- **Alternatives considered**:
  - _Hard-wiring an external email SaaS SDK in `auth/`_: Rejected to keep external provider details behind an injectable port (consistent with Constitution Principle III).

## R5 — Server-Side Workspace Resolution & Cross-Tenant Guards

- **Decision**: Implement two composable guards in `apps/api/src/common/guards/`:
  1. `SessionAuthGuard` — Authenticates `repix_session` cookie, verifies `user.status === 'active'` and unexpired/unrevoked session, attaches `AuthenticatedActor` to request.
  2. `WorkspaceMembershipGuard` — Resolves target workspace ID from route param `:workspaceId` (or `session.activeTenantId` for active-workspace endpoints), queries `tenant_members` (`status = 'active'`) + `tenants` (`status = 'active'`), attaches verified `WorkspaceContext` (`tenantId`, `role`), and logs + rejects (`403 TENANT_ACCESS_DENIED`) any unauthorized access attempt (`FR-010`, `FR-012`).
- **Rationale**:
  - Makes cross-tenant leakage structurally impossible on guarded controllers and sets the exact foundation `002-tenant-rbac` (`F02`) will extend with `@Roles(...)` matrices.
- **Alternatives considered**:
  - _Trusting a client `X-Tenant-Id` header or body `tenantId` without membership lookup_: Explicitly forbidden by Constitution Principle I.

## R6 — Rate Limiting, Structured Logging & Audit Trail

- **Decision**:
  - Enforce endpoint rate limiting via `@nestjs/throttler` (`register`: 5/min, `login`: 10/min, `forgot-password`: 5/min, `reset-password`: 5/min per IP/identifier; configurable for tests).
  - Configure `nestjs-pino` (`pino-http`) with correlation `requestId` (`X-Request-Id`) and strict redaction (`req.headers.cookie`, `res.headers["set-cookie"]`, `req.headers.authorization`, `*.password`, `*.newPassword`, `*.token`).
  - Persist security events to `audit_logs` via `AuditModule` (`FR-012`).
- **Rationale**: Directly fulfills Constitution Principles II, VIII, and X.
- **Alternatives considered**:
  - _Log-only security auditing without DB persistence_: Rejected because `SC-002` and `FR-012` require queryable, durable audit records.

## R7 — Frontend Routing, Auth Context & Bilingual (`ar` RTL / `en` LTR) Shell

- **Decision**: Use `react-router` (`^7.18.5` / declarative client router) inside `apps/web` with:
  - `LocaleProvider` controlling `<html lang="ar|en" dir="rtl|ltr">` and translated dictionary strings (`ar` + `en`) across all auth and workspace screens.
  - `AuthProvider` bootstrapping from `GET /api/v1/auth/me`, guarding `/app/*` routes, redirecting users with zero workspaces to `/onboarding/workspace` (`User Story 1 Scenario 3`), and providing workspace-switcher actions.
- **Rationale**: Keeps the SPA lean, keyboard-accessible, and native in both Arabic RTL (`IBM Plex Sans Arabic`, logical Tailwind utilities) and English LTR (`Inter`).
- **Alternatives considered**:
  - _Heavy i18n framework + state library (Redux/Zustand) at `F01`_: Deferred per Constitution Principle VII (YAGNI); typed translation dictionaries + React Context cover `F01` cleanly and can wrap `i18next`/`tanstack-query` when inbox complexity arrives.
