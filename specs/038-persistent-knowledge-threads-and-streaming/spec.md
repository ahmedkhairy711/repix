# Feature Specification: 038 — Persistent Assistant Threads & Live Token Streaming

## Problem Statement

1. Conversations in `/app/assistant` (Workspace Knowledge Assistant) are lost on page refresh or navigation.
2. Waiting for the full non-streaming completion makes replies feel slow (3–5s blank wait) instead of progressive real-time feedback.

## Requirements

1. **Persistent Per-User, Per-Tenant Assistant Threads (`AssistantThread` & `AssistantMessage`):**
   - `GET /api/v1/workspaces/:workspaceId/copilot/threads` lists the signed-in user's recent threads in the active workspace (strictly scoped by `tenantId` AND `userId`).
   - `GET /api/v1/workspaces/:workspaceId/copilot/threads/:threadId` returns full persisted message history (including citations and screen-redirect actions); returns `404` for another user's or another tenant's thread.
   - `DELETE /api/v1/workspaces/:workspaceId/copilot/threads/:threadId` deletes only the caller's thread in the active workspace.
2. **Live SSE Token Streaming (`POST /api/v1/workspaces/:workspaceId/copilot/knowledge-chat/stream`):**
   - Streams `thread.ready`, `message.delta`, `message.completed`, and `message.error` SSE events using `AiExecutionService.stream(...)`.
   - Persists both user prompt and grounded assistant reply (with citations and actions) atomically so refreshing `/app/assistant` restores the full conversation.
   - Keeps `POST .../knowledge-chat` backwards-compatible (now also returning `threadId`).
3. **Web Assistant Threads Rail (`AssistantThreadsSidebar`):**
   - Displays saved workspace conversations alongside the chat panel in Knowledge mode, with shimmer loading, 1-click thread switching, "New chat", and thread deletion.
