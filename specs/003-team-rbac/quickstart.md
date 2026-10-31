# Quickstart & Validation Guide: Team Invitations & RBAC (`003-team-rbac`)

## Prerequisites

1. Local PostgreSQL 17 running (`pnpm infra:up`).
2. `apps/api/.env` present (copied from `apps/api/.env.example`).

## Apply Database Migration

```bash
pnpm --filter @repix/api prisma:migrate
```

## Automated Verification Suites

```bash
# 1. Build shared contracts
pnpm --filter @repix/contracts build

# 2. Run API unit tests (WorkspaceRoleGuard, hierarchy & last-owner logic, crypto returnTo)
pnpm --filter @repix/api test

# 3. Run API HTTP E2E tests (invitations, role matrix, last-owner protection, session de-scoping, cross-tenant 403, token log redaction)
pnpm --filter @repix/api test:e2e

# 4. Run Web component tests (/app/team Owner/Admin/Agent views, /invitations/accept, /onboarding/workspace pending invites, Arabic RTL)
pnpm --filter @repix/web test

# 5. Full repository CI gate
pnpm check
```

## Manual Walkthrough

1. Start stack with `pnpm dev` and sign in via Google at `http://localhost:5173/login`.
2. Open **Team & Roles** (`/app/team`) from the Deep Navy sidebar.
3. Invite a second Google email as `Agent` and click **Copy invite link**.
4. Open the copied `/invitations/accept?token=...` link in a second browser profile, sign in with that Google email, and click **Accept invitation** to join the workspace immediately as `Agent`.
5. Verify in the `Agent` profile that `/app/team` renders the read-only team directory, and verify in the `Owner` profile that changing roles and revoking the `Agent` immediately revokes their workspace access.
