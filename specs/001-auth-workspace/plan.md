# Implementation Plan: Authentication & Workspace

**Branch**: `[001-auth-workspace]` | **Date**: 2026-10-31 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-auth-workspace/spec.md`

## Summary

Deliver Repix's foundational identity and multi-tenant workspace boundary (`F01`): email/password registration, timing-safe sign-in, server-revocable `HttpOnly` cookie sessions, single-use 60-minute password recovery with all-session revocation, workspace creation with atomic `Owner` membership assignment, multi-workspace switching, cross-tenant authorization guards with persistent security audit logging, and bilingual (`ar` RTL / `en` LTR) authentication and workspace UI screens.

## Technical Context

**Language/Version**: TypeScript `~6.0.2` on Node.js `>=24` (ESM throughout)

**Primary Dependencies**:

- `@repix/api`: NestJS `^12.3.2`, Prisma `^7.10.1` (`@prisma/client`, `@prisma/adapter-pg`, `pg`), `@nestjs/throttler` `^6.7.1`, `class-validator` `^0.15.1`, `class-transformer` `^0.5.1`, `cookie-parser` `^1.4.7`, `nestjs-pino` `^5.3.1`, `@nestjs/swagger` `^12.0.5`, Node `node:crypto` (`scrypt`, `randomBytes`, `createHash`, `timingSafeEqual`)
- `@repix/web`: React `^19.3.1`, Vite `^8.3.5`, `react-router` `^7.18.5`, Tailwind CSS `^4.3.3` + Repix semantic tokens, `lucide-react`
- `@repix/contracts`: Shared zero-dependency auth/workspace DTOs, enums, and error codes

**Storage**: PostgreSQL 17 (`users`, `tenants`, `tenant_members`, `sessions`, `password_reset_tokens`, `audit_logs` via Prisma migrations; local Docker Compose `postgres:17-alpine`)

**Testing**: Vitest `^5.0.5` (API unit + Web component suites with Testing Library) and Supertest `^7.3.1` (API HTTP & cross-tenant negative E2E suites against PostgreSQL)

**Target Platform**: Linux container / Node 24 server (`@repix/api`) + modern desktop & mobile browsers (`@repix/web`)

**Project Type**: Multi-tenant B2B SaaS web application (`pnpm` + `Turborepo` monorepo)

**Performance Goals**: `< 250ms` p95 for session validation and workspace reads (`GET /auth/me`, `GET /workspaces`); `< 2 minutes` end-to-end user registration + workspace setup (`SC-001`)

**Constraints**: Zero client-trusted `tenantId`; zero plaintext passwords or raw session/reset tokens stored in DB or emitted in Pino logs; strict `oxlint --type-aware --deny-warnings`; full Arabic RTL + English LTR parity

**Scale/Scope**: MVP foundation supporting Pilot businesses and multi-workspace owners (`6` database tables, `10` versioned REST endpoints, `6` SPA routes)

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                                 | Pre-Research Check                                                         | Post-Design Check                                                                                                                                                                  |
| :---------------------------------------- | :------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I. Tenant Isolation Is Mandatory**      | PASS — `tenant_members` + server-resolved active workspace required        | PASS — `WorkspaceMembershipGuard` verifies active membership per request; cross-tenant negative E2E suite mandated ([contracts/http-api.md](./contracts/http-api.md))              |
| **II. Security & Privacy by Default**     | PASS — Secrets in env, hashed passwords/tokens, rate-limited auth          | PASS — `scrypt` + dummy-hash anti-enumeration, SHA-256 hashed session/reset tokens, `HttpOnly` cookie + `X-Repix-Client` CSRF guard, Pino redaction ([research.md](./research.md)) |
| **III. Provider Abstraction**             | PASS — Outbound reset email isolated behind `MailSender` port              | PASS — `MailSender` interface keeps SMTP/transactional vendor out of `auth/` domain logic                                                                                          |
| **IV. Reliable Async Processing**         | N/A for synchronous auth/workspace CRUD (`F07` introduces BullMQ webhooks) | PASS — No blocking third-party calls in auth transactions                                                                                                                          |
| **V. Grounded AI & VI. Human Control**    | N/A for `F01`                                                              | N/A for `F01`                                                                                                                                                                      |
| **VII. Modular Monolith**                 | PASS — Encapsulated NestJS modules inside `apps/api`                       | PASS — Clean separation across `prisma`, `audit`, `users`, `tenants`, `memberships`, and `auth` modules                                                                            |
| **VIII. Test Critical Paths**             | PASS — Validation, authz, session revocation & cross-tenant tests planned  | PASS — Explicit unit, Supertest E2E, and RTL/LTR UI component tests mapped in [quickstart.md](./quickstart.md)                                                                     |
| **IX. Accessibility, RTL & Localization** | PASS — `ar` (RTL) + `en` (LTR) + Repix tokens required                     | PASS — Logical CSS, `LocaleProvider`, keyboard/focus/error states defined in [contracts/ui-routes.md](./contracts/ui-routes.md)                                                    |
| **X. Observability & Cost Visibility**    | PASS — Pino structured logs + `audit_logs`                                 | PASS — Correlation `requestId`, redacted Pino HTTP logs, and `audit_logs` table in [data-model.md](./data-model.md)                                                                |

## Project Structure

### Documentation (this feature)

```text
specs/001-auth-workspace/
├── spec.md              # Feature specification (/speckit-specify)
├── checklists/
│   └── requirements.md  # Spec quality validation checklist
├── plan.md              # This implementation plan (/speckit-plan)
├── research.md          # Phase 0 technical decisions (/speckit-plan)
├── data-model.md        # Phase 1 PostgreSQL & Prisma schema design (/speckit-plan)
├── quickstart.md        # Phase 1 end-to-end validation guide (/speckit-plan)
├── contracts/
│   ├── http-api.md      # REST endpoints, cookies, error codes & DTOs
│   └── ui-routes.md     # Frontend routes, states & RTL/a11y contract
└── tasks.md             # Phase 2 actionable task list (/speckit-tasks)
```

### Source Code (repository root)

```text
packages/contracts/src/
├── auth.ts                          # Auth & workspace DTOs, LanguageCode, error codes
├── enums.ts                         # Existing shared domain enums
├── http.ts                          # Existing API error & pagination envelopes
└── index.ts                         # Barrel exports

apps/api/
├── prisma/
│   ├── schema.prisma                # PostgreSQL models: User, Tenant, TenantMember, Session, PasswordResetToken, AuditLog
│   └── migrations/                  # Versioned SQL migrations
├── src/
│   ├── common/
│   │   ├── crypto/                  # scrypt password hashing & SHA-256 token helpers
│   │   ├── decorators/              # @CurrentUser, @CurrentWorkspace, @Public
│   │   ├── filters/                 # ApiExceptionFilter -> ApiErrorBody
│   │   ├── guards/                  # CsrfHeaderGuard, SessionAuthGuard, WorkspaceMembershipGuard
│   │   ├── mail/                    # MailSender port + LogOutboxMailSender
│   │   └── prisma/                  # PrismaModule & PrismaService (@prisma/adapter-pg)
│   ├── config/
│   │   └── env.validation.ts        # Extended with DATABASE_URL, SESSION_COOKIE_NAME, SESSION_TTL_DAYS
│   └── modules/
│       ├── audit/                   # AuditModule & AuditService (audit_logs persistence)
│       ├── users/                   # UsersModule & UsersService
│       ├── tenants/                 # TenantsModule, WorkspacesController & TenantsService
│       ├── memberships/             # MembershipsModule & MembershipsService
│       ├── auth/                    # AuthModule, AuthController, AuthService, SessionsService, PasswordResetService
│       └── health/                  # Existing HealthModule
└── test/
    ├── health.e2e-spec.ts           # Existing health E2E test
    └── auth-workspace.e2e-spec.ts   # Registration, login, logout, password reset & cross-tenant isolation E2E suite

apps/web/src/
├── app/
│   ├── app.tsx                      # Router + AuthProvider + LocaleProvider shell
│   └── router.tsx                   # GuestRoute, ProtectedRoute & WorkspaceRequiredRoute guards
├── components/
│   ├── brand/repix-logo.tsx         # Existing Pixel-R brand mark
│   └── ui/                          # Token-aligned Button, Input, Select, Label, Alert primitives
├── features/
│   ├── auth/                        # LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage + tests
│   └── workspace/                   # CreateWorkspacePage, WorkspaceShellPage, WorkspaceSwitcher + tests
└── lib/
    ├── api-client.ts                # Fetch wrapper with credentials: 'include' & X-Repix-Client header
    └── i18n/                        # Arabic (ar) + English (en) dictionaries & LocaleProvider
```

**Structure Decision**: Extends the existing `pnpm` + `Turborepo` monorepo (`packages/contracts`, `apps/api`, `apps/web`) established in `ADR-0001` and `ADR-0002`, keeping domain ownership modular inside `apps/api/src/modules/*` and vertical feature slices inside `apps/web/src/features/*`.

## Complexity Tracking

No Constitution violations — table intentionally omitted.
