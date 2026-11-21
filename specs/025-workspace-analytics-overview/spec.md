# Feature Specification: 025 — Workspace Overview Analytics & Live Channel Onboarding

## Goal

Turn the Repix Workspace Overview (`/app`) into a real-time B2B SaaS command center backed strictly by tenant-isolated PostgreSQL data, and activate the real `Channels` onboarding step now that WhatsApp Cloud API (`008`) and Facebook Messenger (`023`) are shipped.

## Functional Requirements

1. **Live Channel Onboarding (`GET /api/v1/workspaces/:workspaceId/onboarding-status`)**:
   - Replace the placeholder `channels: 'coming_soon'` status with real database state: `'done'` when the tenant has at least one connected channel (`status !== 'disconnected'`), `'todo'` otherwise.
   - `availableCount` becomes `5` (Profile, Hours, Team, Channels, Knowledge).
   - Clicking the Channels step in the UI navigates directly to `/app/channels`.
2. **Workspace Overview Analytics (`GET /api/v1/workspaces/:workspaceId/overview-analytics?days=7|30`)**:
   - Accessible to authenticated workspace members (`Owner`, `Admin`, `Agent`) via `SessionAuthGuard`, `WorkspaceMembershipGuard`, and `WorkspaceRoleGuard`.
   - Returns strictly tenant-scoped live aggregates for:
     - **Conversations**: `openCount`, `pendingCount`, `closedCount`, `unreadConversationsCount` (per requesting member), `inboundMessagesWindow`, `aiRepliesWindow`, `agentRepliesWindow`, `aiPausedCount`.
     - **Leads**: `totalCount`, `newInWindowCount`, `qualifiedCount`, `wonCount`.
     - **Channels**: `connectedCount`, `whatsappCount`, `messengerCount`, `errorCount`.
     - **Knowledge**: `approvedCount`, `draftCount`.
     - **Copilot**: `connectedSystemsCount`, `enabledActionsCount`, `executionsWindow`, `completedExecutionsWindow`, `pendingApprovalsCount`.
   - Window parameter `days` supports `7` (default) and `30` (clamped safely to `7` or `30`).
3. **Overview Dashboard UI (`apps/web`)**:
   - Displays a responsive KPI Command Center grid (`WorkspaceAnalyticsGrid`) with `7d / 30d` period switching, refresh action, and clickable drill-down links to Inbox, Leads, AI Settings, Action Studio, Channels, and Knowledge Base.
   - Full Arabic (RTL) and English (LTR) localization, Light & Dark mode compatibility, and zero filler/placeholder numbers.

## Security & Tenant Isolation

- Every Prisma query MUST filter by `tenantId = workspace.id` resolved from the authenticated session & `WorkspaceMembershipGuard`.
- Cross-tenant negative E2E test MUST verify a user from Workspace B receives `403 TENANT_ACCESS_DENIED` on `GET /api/v1/workspaces/:workspaceA/overview-analytics`.
