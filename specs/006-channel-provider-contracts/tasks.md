# Tasks: Channel Provider Contracts & Encrypted Channel Store

**Input**: Design documents from `/specs/006-channel-provider-contracts/`

**Tests**: Required by Constitution VIII.

## Phase 1: Setup

- [x] T001 Add shared DTOs and error codes in `packages/contracts/src/channels.ts`, `packages/contracts/src/auth.ts`, and `packages/contracts/src/index.ts`
- [x] T002 Add `CREDENTIALS_ENCRYPTION_KEY` validation in `apps/api/src/config/env.validation.ts` and its spec, and update `apps/api/.env.example`

## Phase 2: Foundational

- [x] T003 Add models and migration in `apps/api/prisma/schema.prisma` and `apps/api/prisma/migrations/`
- [x] T004 [P] Test and implement encryption in `apps/api/src/common/crypto/secret-box.ts` and its spec
- [x] T005 [P] Add audit actions in `apps/api/src/modules/audit/audit.service.ts` and redaction paths in `apps/api/src/common/logging/pino-config.ts`

## Phase 3: User Story 1 - Provider Contract (P1)

- [x] T006 [US1] Define the contract in `apps/api/src/modules/channels/contracts/channel-provider.ts`
- [x] T007 [US1] Add the registry and its spec in `apps/api/src/modules/channels/`
- [x] T008 [US1] Add the fake provider and contract suite in `apps/api/test/support/`, run from `apps/api/src/modules/channels/contracts/channel-provider.contract.spec.ts`

## Phase 4: User Story 2 - Credential Safety (P1)

- [x] T009 [US2] Implement connect, disconnect, and credential reads in `apps/api/src/modules/channels/channels.service.ts`
- [x] T010 [US2] Add e2e encryption, cross-tenant, conflict, and audit tests in `apps/api/test/channels.e2e-spec.ts`

## Phase 5: User Story 3 - Channel Status (P2)

- [x] T011 [US3] Add the list endpoint and status refresh in `apps/api/src/modules/channels/`
- [x] T012 [US3] Add role and response-shape e2e tests in `apps/api/test/channels.e2e-spec.ts`

## Phase 6: Polish

- [x] T013 Update `docs/product/decisions.md` and `apps/api/src/modules/README.md`
