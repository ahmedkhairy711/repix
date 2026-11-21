# Feature Specification: 026 — Real-Time Unified Inbox (Tenant-Isolated SSE)

## Goal

Deliver instant, sub-second updates to the Unified Inbox (conversation list, unread badges, active thread messages, delivery status ticks, and AI auto-replies) via Server-Sent Events (SSE) without adding extra infrastructure or violating modular monolith boundaries.

## Functional Requirements

1. **Authenticated, Tenant-Isolated SSE Endpoint (`GET /api/v1/workspaces/:workspaceId/conversations/events`)**:
   - Protected by `SessionAuthGuard`, `WorkspaceMembershipGuard`, and `WorkspaceRoleGuard` (`Owner`, `Admin`, `Agent`).
   - Emits JSON `InboxRealtimeEvent` frames strictly scoped to `workspace.id`:
     - `message.created` (inbound webhook message, outbound agent reply, or AI auto-reply)
     - `message.status_updated` (WhatsApp/Messenger sent/delivered/read/failed receipts)
     - `conversation.updated` (status transitions, AI pause/resume)
     - `heartbeat` every 25s to keep reverse proxies and browser connections healthy.
2. **Instant Frontend Push Sync (`useInboxEvents`)**:
   - Opens `EventSource(..., { withCredentials: true })` when viewing the Unified Inbox.
   - Immediately refreshes the conversation list, unread counts, and the currently open conversation thread when a matching event arrives.
   - Falls back gracefully if `EventSource` is unavailable or disconnects.

## Security & Tenant Isolation

- Subscribers only receive events whose `tenantId === workspace.id`.
- Cross-tenant requests to `/workspaces/:otherWorkspaceId/conversations/events` return `403 TENANT_ACCESS_DENIED`.
- Event payloads carry only minimal opaque IDs (`conversationId`, `messageId`) — no customer PII or message bodies are broadcast over the stream; the client fetches authorized records via existing tenant-guarded REST endpoints.
