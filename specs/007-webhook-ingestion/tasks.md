# Tasks: Webhook Event Ingestion & Queue

**Input**: Design documents from `/specs/007-webhook-ingestion/`

**Tests**: Required by Constitution VIII.

## Phase 1: Setup

- [x] T001 Add `bullmq`, `REDIS_URL` validation, the CI Redis service, and raw body capture in `apps/api/package.json`, `apps/api/src/config/`, `.github/workflows/ci.yml`, and `apps/api/src/main.ts`
- [x] T002 Add shared DTOs and error codes in `packages/contracts/src/`

## Phase 2: Foundational

- [x] T003 Add the model and migration in `apps/api/prisma/`
- [x] T004 Add `verifySubscription` to the contract, fake provider, and suite
- [x] T005 Add the CSRF exemption in `apps/api/src/common/`, and routing lookup in `ChannelsService`

## Phase 3: User Story 1 - Ingestion (P1)

- [x] T006 [US1] Implement ingestion in `apps/api/src/modules/webhook-events/webhook-events.service.ts`
- [x] T007 [US1] Add the producer and public controller in `apps/api/src/modules/webhook-events/`
- [x] T008 [US1] Add signature, duplicate, batch, outage, and subscription tests in `apps/api/test/webhook-events.e2e-spec.ts`

## Phase 4: User Story 2 - Recovery (P1)

- [x] T009 [US2] Implement claim, retry, and sweep in the service and `webhook-event.worker.ts`
- [x] T010 [US2] Add retry, exhaustion, crash, and real Redis tests

## Phase 5: User Story 3 - Inspect and Replay (P2)

- [x] T011 [US3] Add the workspace controller, replay, and audit
- [x] T012 [US3] Add role and cross-tenant tests

## Phase 6: Polish

- [x] T013 Update `docs/product/decisions.md`
