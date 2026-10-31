# Quickstart & End-to-End Validation (`001-auth-workspace`)

Runnable verification steps once `001-auth-workspace` tasks in `tasks.md` are implemented.

## 1. Prerequisites & Infrastructure

```bash
# Start PostgreSQL 17 (:5433) and Redis 8 (:6379)
pnpm infra:up

# Ensure local env files exist
cp -n apps/api/.env.example apps/api/.env
cp -n apps/web/.env.example apps/web/.env

# Apply Prisma migrations and generate client
pnpm --filter @repix/api prisma:migrate
```

## 2. Automated Verification Suite

```bash
# Run full workspace gate: format + type-aware oxlint + tsc + unit tests + Supertest E2E + build
pnpm check
```

Expected E2E & unit test assertions covered by `pnpm check`:

1. **Registration & Owner Workspace (`User Story 1`)**: `POST /api/v1/auth/register` creates user + tenant + `owner` membership atomically and establishes `repix_session`.
2. **Session Lifecycle & Non-Enumeration (`User Story 2`, `SC-003`, `SC-004`)**: `POST /api/v1/auth/login` rejects unknown vs wrong-password requests with identical `401 INVALID_CREDENTIALS`; `POST /api/v1/auth/logout` revokes the server session immediately so subsequent `GET /api/v1/auth/me` returns `401`.
3. **Cross-Tenant Isolation Negative Suite (`User Story 3`, `SC-002`)**: User A (member of Workspace A only) receives `403 TENANT_ACCESS_DENIED` on `GET /api/v1/workspaces/:workspaceBId` and `POST /api/v1/workspaces/:workspaceBId/switch`, and `audit_logs` records `workspace.access_denied`.
4. **Password Reset & Bulk Session Revocation (`User Story 4`, `SC-004`)**: `POST /api/v1/auth/forgot-password` → `POST /api/v1/auth/reset-password` invalidates the single-use token and revokes all prior sessions for that user.
5. **Bilingual RTL/LTR & UI States (`FR-013`, `SC-005`)**: `@repix/web` component tests verify sign-in, registration, workspace onboarding, workspace switching, error/disabled states, and `ar` (`dir="rtl"`) / `en` (`dir="ltr"`) switching.

## 3. Manual Smoke Walkthrough

```bash
pnpm dev
```

1. Open `http://localhost:5173/register`, switch language to **العربية** (`RTL`), create an account + workspace, and verify arrival at `/app` as `Owner`.
2. Refresh the page and confirm session persistence; create a second workspace via the workspace switcher and toggle between both workspaces.
3. Click **Sign Out** and verify navigating back to `/app` redirects to `/login`.
