# Tasks: Contacts & Conversations Core

**Input**: Design documents from `/specs/009-conversations-core/`

**Tests**: Required by Constitution VIII.

- [x] T001 Add models and migration in `apps/api/prisma/`
- [x] T002 [P] Test and implement delivery progression in `apps/api/src/modules/conversations/delivery-status.policy.ts`
- [x] T003 [US1] Implement message ingestion in `apps/api/src/modules/conversations/conversation-ingestion.service.ts`
- [x] T004 [US2] Implement status updates in the same service
- [x] T005 Register the handler in `apps/api/src/modules/webhook-events/webhook-events.module.ts` and remove the placeholder
- [x] T006 Add e2e tests in `apps/api/test/conversations.e2e-spec.ts`
- [ ] T007 Live WhatsApp message stored as a conversation
