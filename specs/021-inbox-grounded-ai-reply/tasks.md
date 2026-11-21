# Tasks: 021-inbox-grounded-ai-reply

- [x] T001 Add `AiHandoffReason`, `AiDraftSourceDto`, `SuggestAiReplyInput`, and `SuggestAiReplyResultDto` to `packages/contracts/src/inbox.ts` and build `@repix/contracts`.
- [x] T002 Implement deterministic safety guardrails (`inbox-ai-policy.ts`) and unit tests (`inbox-ai-policy.spec.ts`).
- [x] T003 Implement `InboxAiService` (`inbox-ai.service.ts`) with fail-closed KB grounding, handoff bypass, and pre/post conversation version verification + unit tests (`inbox-ai.service.spec.ts`).
- [x] T004 Wire `AiModule` + `KnowledgeModule` in `ConversationsModule`, add `SuggestAiReplyDto` and `POST :conversationId/ai-suggest` in `ConversationsController`.
- [x] T005 Add live Postgres E2E tests in `apps/api/test/inbox-ai.e2e-spec.ts` (including cross-tenant negative test, fail-closed zero-KB, human handoff bypass, and stale version 409).
- [x] T006 Integrate "Suggest AI Reply" button, grounded source badges, and handoff guidance into `apps/web/src/features/inbox/` + AR/EN i18n messages + tests.
- [x] T007 Run `pnpm format` and full `pnpm check` CI gate.
