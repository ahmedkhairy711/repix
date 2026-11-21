# Feature Specification: Copilot Enterprise Suite (Multi-Step Chaining, KB Grounding, Audit & Analytics, Chat UX Pro & Laravel Auto-Export)

**Feature Branch:** `020-copilot-enterprise-suite`
**Created:** 2026-11-21
**Status:** In Implementation
**Dependencies:** `013-knowledge-base`, `015-action-catalog-egress`, `017-copilot-runtime-sse`, `018-embedded-copilot-widget`, `019-copilot-pro-ux-and-routing`

## 1. User Stories & Acceptance Criteria

### US-1: Multi-Step Local Fetch Chaining in Level 1 (`browser_proxy`) (P1)

- **As a** CRM user in Level 1 mode,
- **I want** the Copilot to automatically chain up to 4 sequential browser lookups (e.g., search client by name → fetch client shipments or propose note with resolved `client_id`) without asking me for internal numeric IDs.
- **Acceptance Criteria:**
  - `CopilotEmbedPage` loops up to 4 sequential `step.local_fetch` responses returned by `submitLocalResult` until reaching a terminal event (`run.completed`, `run.action_proposed`, `run.approval_pending`, `run.clarification`, or `run.error`).

### US-2: Built-In Repix Knowledge Base Grounding Tool (P1)

- **As a** CRM employee,
- **I want** the embedded Copilot to answer questions about internal company policies, service pricing, branches, and closures from our approved Repix Knowledge Base alongside live CRM records.
- **Acceptance Criteria:**
  - `CopilotOrchestratorService` exposes built-in Tier 0 tool `repix_search_knowledge` backed by `KnowledgeSearchService.preview()` strictly scoped to `ctx.tenantId` approved entries.

### US-3: System Audit Trail, Analytics & Bulk Action Controls in Action Studio (P1)

- **As a** workspace owner/admin,
- **I want** an Activity & Audit tab showing execution KPIs, top actions, and recent executions (status, actor, HTTP code, duration), plus search/filter and one-click "Enable All Tier 0 Read Actions" bulk toggle.
- **Acceptance Criteria:**
  - `GET /api/v1/workspaces/:workspaceId/external-systems/:systemId/audit` enforces tenant isolation + membership and returns `SystemAuditSummaryDto`.
  - `POST /api/v1/workspaces/:workspaceId/external-systems/:systemId/actions/bulk-toggle` enforces Owner/Admin RBAC + CSRF + tenant isolation and toggles matching actions atomically.
  - Cross-tenant negative test verifies 404/403 when accessing another tenant's audit or bulk-toggle endpoints.

### US-4: Chat UX Pro (Session Persistence, New Chat, Voice Input, CSV Export, Clickable Links & Dark Theme Sync) (P1)

- **As a** CRM employee using the embedded widget daily,
- **I want** my active chat to survive page reloads (with a "New Chat" reset button), Arabic/English voice dictation when supported, one-click UTF-8 CSV export on Markdown tables, clickable internal CRM links (`[label](/path)` → `REPIX_NAVIGATE`), and automatic dark/light theme sync (`theme: 'light' | 'dark' | 'auto'`).

### US-5: Laravel Zero-Manual-YAML OpenAPI Exporter (P2)

- **As a** Laravel CRM developer onboarding to Repix,
- **I want** a drop-in Artisan command `php artisan repix:export-openapi` that introspects routes and `FormRequest` validation rules into an OpenAPI 3.0.3 JSON file ready for Action Studio import.
