# Feature Specification: Grounded AI Inbox Reply & Safe Human Handoff

**Feature Branch:** `021-inbox-grounded-ai-reply`
**Created:** 2026-11-21
**Status:** In Implementation
**Dependencies:** `010-unified-inbox`, `012-leads`, `013-knowledge-base`, `014-ai-provider-core`

## 1. Problem Statement

Repix already provides an official WhatsApp Cloud API Unified Inbox (`008`–`011`), Leads CRM (`012`), Approved Knowledge Base (`013`), and Multi-Provider AI Core (`014`), but agents inside the Unified Inbox cannot yet generate grounded AI replies backed by approved Knowledge Entries with deterministic human-handoff protection.

## 2. User Stories & Acceptance Criteria

### US-1: Grounded AI Reply Suggestion in Unified Inbox (P1)

- **As a** workspace agent/admin/owner handling a WhatsApp conversation in `/app/inbox`,
- **I want** a one-click "Suggest AI Reply" button that searches our approved Knowledge Base and drafts a grounded Arabic/English answer into the composer with source citations.
- **Acceptance Criteria:**
  - `POST /api/v1/workspaces/:workspaceId/conversations/:conversationId/ai-suggest` enforces Session Auth, Workspace Membership, RBAC (`owner`/`admin`/`agent`), CSRF header, and strict `tenant_id` isolation.
  - AI prompt includes ONLY approved tenant Knowledge Base matches and active closures from `KnowledgeSearchService.preview()`.
  - Every LLM call is metered under `AiFeatureSource.Messaging` via `AiExecutionService`.
  - Returned `SuggestAiReplyResultDto` lists `sources` (exact Knowledge Entry titles used) and `extractedLeadSignals` (e.g. detected customer phone).

### US-2: Fail-Closed Grounding & Immediate Human Handoff (P1 — Constitution §3.6)

- **As a** business owner,
- **I want** the AI to NEVER fabricate prices, availability, policies, or medical advice, and to immediately recommend human handoff when a customer asks for a human or asks an unsupported/medical question.
- **Acceptance Criteria:**
  - Customer human-handoff phrases (Arabic & English) bypass the LLM entirely and return `handoffRecommended: true`, `handoffReason: 'customer_requested_human'`, `suggestedReply: null`.
  - Medical/legal sensitive topics bypass the LLM entirely and return `handoffRecommended: true`, `handoffReason: 'sensitive_or_medical'`, `suggestedReply: null`.
  - When `KnowledgeSearchService.preview()` finds zero approved matches and zero active closures, the LLM is NOT called; returns `grounded: false`, `handoffRecommended: true`, `handoffReason: 'no_grounded_knowledge'`, `suggestedReply: null`.
  - Closed conversations return `handoffReason: 'conversation_closed'` without invoking the LLM.
  - Optimistic version check (`expectedVersion`) rejects stale requests (`409 Conflict`) and re-checks conversation state/version after LLM completion so stale responses cannot overwrite human takeover.

### US-3: Cross-Tenant Isolation (P1 — Constitution §3.1)

- Cross-tenant negative test verifies `403` / `404` when another workspace attempts to invoke `ai-suggest` on a conversation belonging to Tenant A.
