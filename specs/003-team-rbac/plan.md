# Implementation Plan: Tenant Membership, Team Invitations & Role-Based Access Control

**Branch**: `003-team-rbac` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-team-rbac/spec.md`

## Summary

Deliver Feature `F02` (`003-team-rbac`): declarative role-based access control (`@Roles` + `WorkspaceRoleGuard`), full tenant-scoped team roster and role/revocation management with strict `Owner > Admin > Agent` hierarchy and last-owner protection, dual-path Google-verified workspace invitations (hashed 7-day tokens with one-time shareable URL + in-app pending invite discovery), immediate session de-scoping on member revocation, token log redaction, and bilingual (`ar` RTL / `en` LTR) **Team & Roles** (`/app/team`) + **Accept Invitation** (`/invitations/accept`) UI using exclusively vector SVG brand assets.

## Technical Context

**Language/Version**: TypeScript 5.9 (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`) on Node.js 24 LTS

**Primary Dependencies**: NestJS 12 (`@repix/api`), Prisma 7 (`@prisma/adapter-pg`), React 19 + Vite 8 + React Router 7 + Tailwind CSS v4 (`@repix/web`), shared zero-dep `@repix/contracts`

**Storage**: PostgreSQL 17 (`tenants`, `users`, `tenant_members`, `sessions`, `audit_logs`, plus new additive `workspace_invitations` table and `invitation_status` enum)

**Testing**: Vitest + `@nestjs/testing` + Supertest (`apps/api`), Vitest + Testing Library + JSDOM (`apps/web`)

**Target Platform**: Split-ready monorepo web SPA + modular monolith REST API (`/api/v1`)

**Project Type**: Multi-tenant B2B SaaS web application (`@repix/contracts`, `@repix/api`, `@repix/web`)

**Performance Goals**: `<100ms` p95 on workspace roster, role checks, and invitation mutations

**Constraints**: Mandatory `tenant_id` scoping on every query, SHA-256 hashed invitation tokens at rest, zero raw tokens in logs or list endpoints, last-owner invariant enforced transactionally, zero `.png` brand logos (vector SVG only)

**Scale/Scope**: 1 additive Prisma migration, 8 new/updated REST endpoints, 2 new/updated guards/decorators, and 3 web routes (`/app/team`, `/invitations/accept`, enhanced `/onboarding/workspace`)

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- **I. Tenant Isolation Is Mandatory**: **PASS** — `workspace_invitations` and `tenant_members` carry `tenant_id`; every endpoint enforces `SessionAuthGuard` + `WorkspaceMembershipGuard` + `WorkspaceRoleGuard`; cross-tenant negative tests and role-escalation negative tests included in E2E suite.
- **II. Security & Privacy by Default**: **PASS** — Invitation tokens use 32-byte CSPRNG (`generateOpaqueToken`) hashed with SHA-256 (`hashOpaqueToken`); raw `inviteUrl` returned once on `201` creation only; `pino-config.ts` redacts `token` and nested `returnTo` query parameters; `returnTo` strictly validated as same-origin relative path.
- **VII. Modular Monolith Before Distributed Architecture**: **PASS** — Cleanly encapsulated in `MembershipsModule` (`apps/api/src/modules/memberships/`) and `common/guards/` without adding external services or dependencies.
- **VIII. Test Critical Business and Integration Paths**: **PASS** — Unit tests for `WorkspaceRoleGuard`, role hierarchy, and crypto `returnTo`; Supertest E2E tests for full invitation lifecycle, role matrix (`Owner`/`Admin`/`Agent`), last-owner protection, session de-scoping, cross-tenant `403`, and log redaction; RTL/LTR UI tests for `/app/team`, `/invitations/accept`, and `/onboarding/workspace`.
- **IX. Accessibility, RTL and Localization**: **PASS** — Logical CSS properties, accessible labels/dialogs/alerts, icon+text role/status badges, full `ar` + `en` copy, and vector SVG `<RepixLogo />` only.
- **X. Observability**: **PASS** — Structured `AuditLog` events recorded for every invitation, role change, revocation, and authorization denial.

_Post-Phase 1 Re-check_: All gates PASS with zero constitution violations.

## Project Structure

### Documentation (this feature)

```text
specs/003-team-rbac/
├── plan.md              # Implementation plan
├── research.md          # Phase 0 architectural decisions
├── data-model.md        # Prisma schema & state invariants
├── quickstart.md        # Runnable verification guide
├── checklists/
│   └── requirements.md  # 16/16 spec quality checklist
├── contracts/
│   ├── http-api.md      # REST endpoint & error contracts
│   └── ui-routes.md     # SPA route & role-aware UI contracts
└── tasks.md             # Dependency-ordered execution tasks
```

### Source Code (repository root)

```text
packages/contracts/src/
├── auth.ts              # Extended AuthErrorCode
├── memberships.ts       # Team member & invitation DTOs + inputs
└── index.ts             # Re-export memberships contracts

apps/api/
├── prisma/
│   ├── schema.prisma    # InvitationStatus enum + WorkspaceInvitation model
│   └── migrations/      # Additive migration for workspace_invitations
├── src/
│   ├── common/
│   │   ├── crypto/crypto.util.ts              # Optional safe returnTo in OAuth state cookie
│   │   ├── decorators/roles.decorator.ts      # @Roles(...TenantRole[])
│   │   ├── guards/workspace-role.guard.ts     # Role authorization + audit on 403
│   │   ├── logging/pino-config.ts             # Nested returnTo/inviteUrl redaction
│   │   └── mail/                              # sendWorkspaceInvitationEmail port & outbox
│   └── modules/
│       ├── audit/audit.service.ts             # Team & RBAC audit action constants
│       ├── auth/                              # Optional returnTo pass-through on Google OAuth
│       └── memberships/
│           ├── dto/                           # Invite, role update, token accept DTOs
│           ├── memberships.service.ts         # Roster, hierarchy, invites, revocation
│           ├── workspace-members.controller.ts# /workspaces/:workspaceId/members & invitations
│           ├── invitations.controller.ts      # /invitations/mine & accept endpoints
│           └── memberships.module.ts
└── test/
    ├── team-rbac.e2e-spec.ts                  # Full RBAC, invitations & cross-tenant E2E suite
    └── log-redaction.e2e-spec.ts              # Extended for invitation token redaction

apps/web/src/
├── app/router.tsx                             # /app layout routes (/app, /app/team) + /invitations/accept
├── features/
│   ├── auth/                                  # Optional returnTo support in startGoogleSignIn
│   ├── team/
│   │   ├── team-api.ts                        # Typed HTTP client for members & invitations
│   │   ├── team-page.tsx                      # Bilingual Team & Roles management view
│   │   ├── accept-invitation-page.tsx         # Token-based invitation acceptance screen
│   │   └── team-page.test.tsx                 # Owner/Admin/Agent + accept + RTL component tests
│   └── workspace/
│       ├── create-workspace-page.tsx          # Pending invitations banner & 1-click join
│       └── workspace-shell-page.tsx           # Shared WorkspaceLayout with live Team sidebar item
└── lib/i18n/messages.ts                       # English & Arabic team/invitation strings
```

**Structure Decision**: Preserves the split-ready monorepo boundaries (`ADR-0001`, `ADR-0002`): shared pure-TypeScript contracts in `@repix/contracts`, self-contained `memberships` domain module + reusable `WorkspaceRoleGuard` in `@repix/api`, and dedicated `features/team/` vertical slice in `@repix/web`.
