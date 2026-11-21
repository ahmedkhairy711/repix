# Tasks: 026 — Real-Time Unified Inbox (Tenant-Isolated SSE)

- [x] T001: Add `InboxRealtimeEvent` contract to `packages/contracts/src/inbox.ts`.
- [x] T002: Implement `InboxEventsService` + tenant isolation unit test (`inbox-events.service.spec.ts`).
- [x] T003: Publish realtime events from `ConversationIngestionService`, `ConversationsService`, and `InboxAiAutoReplyService`, and expose `@Sse('events')` on `ConversationsController`.
- [x] T004: Add `useInboxEvents` hook in `apps/web/src/features/inbox/` and wire instant refresh into `InboxPage` & `ConversationThread`.
- [x] T005: Add cross-tenant `403` SSE E2E test and verify full CI + live Postgres E2E.
