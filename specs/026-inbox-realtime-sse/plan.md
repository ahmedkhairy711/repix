# Implementation Plan: 026 — Real-Time Unified Inbox (Tenant-Isolated SSE)

- **Contracts (`packages/contracts/src/inbox.ts`)**: Add `InboxRealtimeEvent` union type.
- **API (`apps/api/src/modules/conversations/`)**:
  - `InboxEventsService`: RxJS `Subject` bus filtered strictly by `tenantId`, merged with 25s heartbeat observable, clean shutdown via `OnModuleDestroy`.
  - Publish events from `ConversationIngestionService`, `ConversationsService`, and `InboxAiAutoReplyService`.
  - Expose `@Sse('events')` on `ConversationsController` before `:conversationId`.
- **Web (`apps/web/src/features/inbox/`)**:
  - `useInboxEvents(workspaceId, { onEvent })`: EventSource hook with safe cleanup and zero breakage in jsdom tests.
  - Wire into `InboxPage`, `ConversationThread`, and `useConversationThread`.
- **Verification**:
  - Unit test `inbox-events.service.spec.ts` proving strict tenant isolation.
  - Cross-tenant `403` E2E assertion in `apps/api/test/inbox.e2e-spec.ts`.
  - Full `pnpm check` + live Postgres E2E.
