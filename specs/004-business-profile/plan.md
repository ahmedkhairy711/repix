# Implementation Plan: Business Profile, Working Hours & Onboarding Checklist

**Branch**: `004-business-profile` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add a `businesses` module with one profile per workspace, validated weekly hours, compare-and-set saves, and a derived onboarding status; add a bilingual Business Profile screen, a live open-now status, and a self-updating checklist on the overview.

## Technical Context

**Language/Version**: TypeScript strict on Node.js 24; React 19

**Primary Dependencies**: NestJS, Prisma, React Router, existing UI primitives. No new dependencies.

**Storage**: PostgreSQL: one additive table and enum with a backfill

**Testing**: Vitest unit tests, Supertest e2e with cross-tenant negatives, Testing Library

**Constraints**: Tenant scoping on every query, no profile values in logs or audit metadata, Arabic and English parity

**Scale/Scope**: 4 endpoints, 1 route, 1 overview section

## Constitution Check

- **I. Tenant Isolation**: **PASS** — `tenant_id` on the table; session, membership, and role guards on every endpoint; cross-tenant negative tests.
- **II. Security & Privacy**: **PASS** — audit stores changed field names only; no contact details logged.
- **VI. Grounded AI**: **PASS** — no AI behavior; profile facts are not yet an AI source.
- **VII. Modular Monolith**: **PASS** — new module uses exported services for tenant and membership data.
- **VIII. Tests**: **PASS** — role matrix, stale saves, hours edge cases, reference open-status set.
- **IX. Accessibility & RTL**: **PASS** — labelled fields, keyboard operable, both languages.

## Structure

```text
packages/contracts/src/business.ts
apps/api/src/modules/businesses/
apps/api/test/business-profile.e2e-spec.ts
apps/web/src/features/business/
```
