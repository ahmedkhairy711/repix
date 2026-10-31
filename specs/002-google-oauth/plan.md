# Implementation Plan: Google Sign-In Authentication & Workspace Onboarding

**Branch**: `[002-google-oauth]` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-google-oauth/spec.md`

## Summary

Transition Repix authentication from Email/Password forms to **Google Sign-In only** (`OAuth 2.0 Authorization Code + PKCE S256`) while preserving server-revocable `HttpOnly` sessions, isolated multi-tenant workspace onboarding (`/onboarding/workspace`), active workspace switching, cross-tenant `403` authorization guards, structured audit logging, and URL query token redaction.

## Technical Context

**Language/Version**: TypeScript `~6.0.2` on Node.js `>=24` (ESM throughout)

**Primary Dependencies**:

- `@repix/api`: NestJS `^12.3.2`, Prisma `^7.10.1` (`@prisma/client`, `@prisma/adapter-pg`, `pg`), `@nestjs/throttler` `^6.7.1`, `cookie-parser` `^1.4.7`, `nestjs-pino` `^5.3.1`, `@nestjs/swagger` `^12.0.5`, Node `node:crypto` (`randomBytes`, `createHash`, `createHmac`, `timingSafeEqual`) & native `fetch` (zero new runtime dependencies)
- `@repix/web`: React `^19.3.1`, Vite `^8.3.5`, `react-router` `^7.18.5`, Tailwind CSS `^4.3.3` + Repix semantic tokens, `@fontsource-variable/inter`, `@fontsource/ibm-plex-sans-arabic`, `lucide-react`
- `@repix/contracts`: Shared Google OAuth error codes, `AuthenticatedUserDto` (`avatarUrl`), `SessionStateDto`, and workspace DTOs

**Storage**: PostgreSQL 17 (`users` with nullable `password_hash`, `avatar_url`, `email_verified_at`; new `oauth_accounts` table; existing `tenants`, `tenant_members`, `sessions`, `audit_logs` via additive Prisma migration)

**Testing**: Vitest `^5.0.5` (API unit + Web component suites with Testing Library) and Supertest `^7.3.1` (API Google OAuth handshake, state/PKCE validation, account linking, cross-tenant negative E2E, and Pino query redaction suites)

**Target Platform**: Linux container / Node 24 server (`@repix/api`) + modern desktop & mobile browsers (`@repix/web`)

**Project Type**: Multi-tenant B2B SaaS web application (`pnpm` + `Turborepo` monorepo)

**Performance Goals**: `< 100ms` p95 for `/auth/google/start` redirect generation; `< 250ms` p95 local session validation (`GET /auth/me`); `< 45s` end-to-end Google sign-in + workspace onboarding (`SC-001`)

**Constraints**: Zero new third-party auth SDK dependencies; zero client-trusted `tenantId`; zero raw OAuth codes, access tokens, state secrets, or session cookies in DB or Pino logs; strict `oxlint --type-aware --deny-warnings`; full Arabic RTL + English LTR parity

**Scale/Scope**: `1` new database table (`oauth_accounts`) + additive `users` columns, `2` Google OAuth endpoints + `5` retained session/workspace endpoints (`4` password endpoints retired), `3` active SPA screens + `3` legacy route redirects

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                                 | Pre-Research Check                                                   | Post-Design Check                                                                                                                                                     |
| :---------------------------------------- | :------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I. Tenant Isolation Is Mandatory**      | PASS — Active workspace resolved strictly from `tenant_members`      | PASS — Google callback sets `activeTenantId` only from verified memberships; cross-tenant `403` E2E tests mandated ([contracts/http-api.md](./contracts/http-api.md)) |
| **II. Security & Privacy by Default**     | PASS — PKCE + CSRF state + verified email + log redaction required   | PASS — Single-use HMAC-signed `HttpOnly` state cookie, PKCE `S256`, `email_verified === true` gate, and Pino URL query redaction ([research.md](./research.md))       |
| **III. Provider Abstraction**             | PASS — Isolate Google HTTP exchange behind an injectable client port | PASS — `GoogleOAuthClient` (`GOOGLE_OAUTH_CLIENT`) decouples `AuthService` from Google's HTTP wire format                                                             |
| **IV. Reliable Async Processing**         | N/A for interactive OAuth browser redirect                           | PASS — Fast redirect handshake with bounded `fetch` timeout                                                                                                           |
| **V. Grounded AI & VI. Human Control**    | N/A for `002-google-oauth`                                           | N/A for `002-google-oauth`                                                                                                                                            |
| **VII. Modular Monolith**                 | PASS — Encapsulated inside `apps/api/src/modules/auth` & `users`     | PASS — Zero new runtime dependencies, microservices, or external stores introduced                                                                                    |
| **VIII. Test Critical Paths**             | PASS — Callback validation, account linking, cross-tenant E2E & UI   | PASS — Unit, Supertest E2E, log redaction, and bilingual RTL/LTR component tests mapped in [quickstart.md](./quickstart.md)                                           |
| **IX. Accessibility, RTL & Localization** | PASS — `ar` (RTL) + `en` (LTR) + Repix tokens + light/dark themes    | PASS — Logical CSS, accessible alerts for cancelled/failed OAuth, legacy route redirects in [contracts/ui-routes.md](./contracts/ui-routes.md)                        |
| **X. Observability & Cost Visibility**    | PASS — Pino structured logs + `audit_logs` events                    | PASS — `auth.google_register`, `auth.google_login`, and `auth.google_callback_rejected` persisted without secrets ([data-model.md](./data-model.md))                  |

## Project Structure

### Documentation (this feature)

```text
specs/002-google-oauth/
├── spec.md              # Feature specification (/speckit-specify)
├── checklists/
│   └── requirements.md  # Spec quality validation checklist (16/16 pass)
├── plan.md              # This implementation plan (/speckit-plan)
├── research.md          # Phase 0 technical decisions (/speckit-plan)
├── data-model.md        # Phase 1 PostgreSQL & Prisma schema design (/speckit-plan)
├── quickstart.md        # Phase 1 end-to-end validation guide (/speckit-plan)
├── contracts/
│   ├── http-api.md      # Google OAuth & session HTTP contract
│   └── ui-routes.md     # Frontend routes, OAuth states & RTL/a11y contract
└── tasks.md             # Phase 2 actionable task list (/speckit-tasks)
```

### Source Code (repository root)

```text
packages/contracts/src/
├── auth.ts                          # Updated Google-only auth DTOs, OAuthLoginErrorCode & avatarUrl
├── enums.ts                         # Existing shared domain enums
├── http.ts                          # Existing API error & pagination envelopes
└── index.ts                         # Barrel exports

apps/api/
├── .env.example                     # Updated with GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALLBACK_URL
├── prisma/
│   ├── schema.prisma                # Nullable User.passwordHash + avatarUrl + emailVerifiedAt + OAuthAccount
│   └── migrations/                  # Additive SQL migration for Google OAuth
├── src/
│   ├── common/
│   │   ├── crypto/crypto.util.ts    # PKCE S256 challenge & HMAC state cookie sign/verify helpers
│   │   └── logging/pino-config.ts   # URL query redaction (?code=[REDACTED]&state=[REDACTED])
│   ├── config/
│   │   └── env.validation.ts        # Validated Google OAuth env config
│   └── modules/
│       ├── users/users.service.ts   # Google identity lookup, email linking & passwordless user creation
│       └── auth/
│           ├── google/              # GoogleOAuthClient interface + HttpGoogleOAuthClient + state helper
│           ├── auth.controller.ts   # GET /auth/google/start, GET /auth/google/callback, /me, /logout, /active-workspace
│           ├── auth.service.ts      # Google OAuth orchestration, session issuance & audit logging
│           └── auth.module.ts       # Module wiring
└── test/
    ├── auth-workspace.e2e-spec.ts   # Google OAuth signup, login, linking, tamper rejection & cross-tenant 403 E2E
    └── log-redaction.e2e-spec.ts    # Verifies OAuth ?code & ?state and cookies never leak into Pino logs

apps/web/src/
├── app/router.tsx                   # /login, legacy redirects (/register, /forgot-password, /reset-password), /onboarding/workspace, /app
├── features/
│   ├── auth/
│   │   ├── auth-api.ts              # getGoogleStartUrl(lang), getSession, logout, createWorkspace, switchWorkspace
│   │   ├── auth-provider.tsx        # Session bootstrap, logout & workspace switching context
│   │   ├── login-page.tsx           # One-click "Continue with Google" CTA + localized OAuth alert states
│   │   └── login-page.test.tsx      # Bilingual RTL/LTR, Google redirect URL, error alerts & sign-out tests
│   └── workspace/
│       ├── create-workspace-page.tsx
│       ├── create-workspace-page.test.tsx
│       └── workspace-shell-page.tsx # Displays Google user avatarUrl (when present) or initials
└── lib/i18n/messages.ts             # Localized Google Sign-In & OAuth alert strings (en + ar)
```

**Structure Decision**: Extends the existing `@repix/contracts`, `@repix/api`, and `@repix/web` monorepo packages in place, retiring unused password-only files cleanly so there is zero dead code left behind.

## Complexity Tracking

No Constitution violations — table intentionally omitted.
