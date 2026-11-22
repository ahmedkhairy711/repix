# Implementation Plan: 038 — Persistent Assistant Threads & Live Token Streaming

- **Database (`apps/api/prisma/schema.prisma`):** Add `AssistantThread` (`assistant_threads`) and `AssistantMessage` (`assistant_messages`) with `tenant_id` indexes and cascading deletes, plus Prisma migration.
- **Contracts (`packages/contracts/src/copilot.ts`):** Add `AssistantThreadSummaryDto`, `AssistantThreadMessageDto`, `AssistantThreadDetailDto`, `KnowledgeChatStreamEvent`, and optional `threadId` on `WorkspaceKnowledgeChatInput` / `WorkspaceKnowledgeChatResponseDto`.
- **API (`apps/api/src/modules/copilot/`):**
  - `assistant-threads.service.ts`: tenant+user scoped CRUD and atomic turn persistence.
  - `workspace-knowledge-chat.service.ts`: add `streamChat(...)` using `AiExecutionService.stream(...)` and persist turns via `AssistantThreadsService`.
  - `dto/workspace-knowledge-chat.dto.ts`: accept optional `@IsUUID() threadId?: string`.
  - `workspace-copilot-portal.controller.ts`: expose `GET /threads`, `GET /threads/:threadId`, `DELETE /threads/:threadId`, and `POST /knowledge-chat/stream`.
  - Tests: update unit tests + E2E tests (streaming SSE, persistence across reload, thread deletion, cross-tenant `403`, cross-user `404`).
- **Web (`apps/web/src/features/assistant/`):**
  - `assistant-api.ts`: add thread APIs + `streamKnowledgeChat` Fetch SSE client.
  - `assistant-threads-sidebar.tsx`: dedicated clean sidebar component (≤ 130 lines).
  - `use-assistant-portal.ts` & `assistant-page.tsx`: wire live streaming + thread persistence + sidebar cleanly under `max-lines: 420`.
