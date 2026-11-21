# Tasks: 022-inbox-ai-auto-reply

- [x] T001 Update `@repix/contracts` (`ai.ts`, `inbox.ts`), Prisma schema, and SQL migration (`20261121120000_add_inbox_ai_auto_reply`), apply to dev & test DBs, regenerate Prisma client, and build `@repix/contracts`.
- [x] T002 Support `autoReplyEnabled` in `UpdateWorkspaceAiConfigDto` and `AiConfigService`.
- [x] T003 Implement `InboxAiReplyQueue`, `InboxAiAutoReplyService`, and `InboxAiReplyWorker` with atomic pre-send state/version re-check, handoff auto-pause, idempotency, and auto-lead phone signal capture + unit tests (`inbox-ai-auto-reply.service.spec.ts`).
- [x] T004 Wire `ConversationIngestionService` enqueue trigger, auto-pause on human `sendMessage()`, `updateAiState()` + `PATCH :conversationId/ai-state`, and `ConversationSummaryDto` mapper updates.
- [x] T005 Extend `apps/api/test/inbox-ai.e2e-spec.ts` with E2E tests for auto-reply toggle, end-to-end auto-reply + lead creation, human takeover race abort, manual pause/resume, and cross-tenant isolation.
- [x] T006 Update `AiSettingsPage`, `MessageBubble`, `ConversationThread`, `inboxApi`, AR/EN `messages.ts`, and Web tests (`ai-settings-page.test.tsx`, `inbox-page.test.tsx`).
- [x] T007 Run `pnpm format` and full `pnpm check` CI gate.
