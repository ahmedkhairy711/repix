# Tasks: 038 — Persistent Assistant Threads & Live Token Streaming

- [x] T001 Add `AssistantThread` and `AssistantMessage` to `schema.prisma`, generate Prisma client, and create SQL migration.
- [x] T002 Add thread & SSE stream DTOs to `packages/contracts/src/copilot.ts`.
- [x] T003 Implement `AssistantThreadsService`, streaming in `WorkspaceKnowledgeChatService`, and thread/SSE routes in `WorkspaceCopilotPortalController`.
- [x] T004 Add E2E tests for persistence, SSE streaming, deletion, cross-tenant `403`, and cross-user `404`.
- [x] T005 Build `AssistantThreadsSidebar`, Fetch SSE streaming client in `assistant-api.ts`, and wire into `use-assistant-portal.ts` & `assistant-page.tsx`.
- [x] T006 Run full CI gate including live Postgres E2E suite.
