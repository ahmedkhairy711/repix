# Tasks: Unified Inbox & Manual Reply

**Input**: Design documents from `/specs/010-unified-inbox/`

**Tests**: Required by Constitution VIII.

## Phase 1: Setup

- [x] T001 Add inbox contracts in `packages/contracts/src/inbox.ts` and remove provisional duplicates from `enums.ts`
- [x] T002 Add message send columns and migration in `apps/api/prisma/`
- [x] T003 Share queue helpers in `apps/api/src/common/queue/queue.util.ts`

## Phase 2: User Stories 1-3 (API)

- [x] T004 [P] Test and implement the reply window and cursor in `apps/api/src/modules/conversations/`
- [x] T005 [US1] Implement list and detail in `conversations.service.ts` and `conversations.controller.ts`
- [x] T006 [US2] Implement queued sending, retry, and sweep in `outbound-messages.service.ts`, `outbound-message.queue.ts`, and `outbound-message.worker.ts`
- [x] T007 [US3] Implement status changes with version checks
- [x] T008 Add e2e tests in `apps/api/test/inbox.e2e-spec.ts`

## Phase 3: Screen

- [x] T009 [US1] Build the list in `apps/web/src/features/inbox/conversation-list.tsx`
- [x] T010 [US2] Build the thread, bubbles, and composer
- [x] T011 Add the route, navigation, icons, and copy in both languages
- [x] T012 Add screen tests and browser checks

## Phase 4: Live

- [x] T013 Read and answer a live WhatsApp conversation from the screen
