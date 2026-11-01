# Tasks: Business Profile, Working Hours & Onboarding Checklist

**Input**: Design documents from `/specs/004-business-profile/`

**Tests**: Required by Constitution VIII.

## Phase 1: Setup

- [x] T001 Add shared DTOs, enums, and error codes in `packages/contracts/src/business.ts`, `packages/contracts/src/auth.ts`, and `packages/contracts/src/index.ts`

## Phase 2: Foundational

- [x] T002 Add the model and migration with backfill in `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`
- [x] T003 Create a profile with each new workspace in `apps/api/src/modules/tenants/tenants.service.ts`
- [x] T004 [P] Add audit actions in `apps/api/src/modules/audit/audit.service.ts`

## Phase 3: User Story 1 - Describe the Business (P1)

- [x] T005 [P] [US1] Test and implement phone normalization in `apps/api/src/modules/businesses/phone-number.ts` and `apps/api/src/modules/businesses/phone-number.spec.ts`
- [x] T006 [US1] Add validation in `apps/api/src/modules/businesses/dto/business-profile.dto.ts`
- [x] T007 [US1] Implement read and update with compare-and-set in `apps/api/src/modules/businesses/businesses.service.ts`
- [x] T008 [US1] Add the controller and module in `apps/api/src/modules/businesses/`
- [x] T009 [US1] Add e2e role, cross-tenant, validation, and stale-save tests in `apps/api/test/business-profile.e2e-spec.ts`
- [x] T010 [US1] Build the screen and route in `apps/web/src/features/business/business-profile-page.tsx` and `apps/web/src/app/router.tsx`

## Phase 4: User Story 2 - Working Hours (P1)

- [x] T011 [P] [US2] Test and implement validation in `apps/api/src/modules/businesses/working-hours.policy.ts` and its spec
- [x] T012 [US2] Add the hours endpoint in `apps/api/src/modules/businesses/`
- [x] T013 [P] [US2] Test and implement status in `apps/web/src/features/business/open-status.ts` and its test
- [x] T014 [US2] Build the editor in `apps/web/src/features/business/working-hours-card.tsx`

## Phase 5: User Story 3 - Onboarding Checklist (P2)

- [x] T015 [US3] Add the derived status endpoint in `apps/api/src/modules/businesses/` and `apps/api/src/modules/memberships/memberships.service.ts`
- [x] T016 [US3] Replace the overview setup list in `apps/web/src/features/workspace/workspace-shell-page.tsx`

## Phase 6: Polish

- [x] T017 Add Arabic and English copy in `apps/web/src/lib/i18n/messages.ts`
- [x] T018 Add screen tests in `apps/web/src/features/business/business-profile-page.test.tsx`
- [x] T019 Render every state in both languages and themes; run the full verification suite
