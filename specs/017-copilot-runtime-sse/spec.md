# Feature Specification: Copilot Runtime, Host JWT Identity & SSE Streaming

**Feature Branch**: `017-copilot-runtime-sse`

**Created**: 2026-11-20

**Status**: Draft

**Input**: "Build the Copilot Runtime supporting all 3 execution modes (`browser_proxy`, `user_token_passthrough`, `server_act_as` via Host JWT), a bounded 5-step LLM Planner Loop (Multi-Read lookups, missing-field clarification, Single-Write proposal with deterministic Policy Gate), SSE event streaming, tamper-proof Tier 1 confirmation execution (re-evaluating policy on inline edits), Level 1 local-fetch callback resumption, and role-aware Embedded Widget manager approvals."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Verify Host Identity Across All 3 Modes & Stream Bounded Planning via SSE (Priority: P1)

An employee inside a connected CRM sends a natural-language request in Arabic or English along with current page context. Repix verifies their identity according to the system's execution mode (Host JWT for `server_act_as`, `/api/me` ephemeral token check for `user_token_passthrough`, or browser context for `browser_proxy`), filters tools pre-LLM via RBAC, runs bounded lookup reads (up to 5 steps) streaming status events via SSE, and either replies with grounded read data, asks a clarifying question, or stops and proposes a signed Action Confirmation Card / Manager Approval Card.

### User Story 2 - Tamper-Proof Tier 1 Confirmation & Re-Evaluation on Inline Edits (Priority: P1)

When the employee confirms a proposed Tier 1 action, Repix validates the confirmation token and payload hash, re-applies server-bound parameters, re-evaluates policy rules if any parameter was edited in the preview card (automatically escalating to Tier 2 if a threshold is crossed), and executes deterministically without LLM involvement.

### User Story 3 - Role-Aware Embedded Widget Manager Approvals (Priority: P1)

A CRM manager opens the Approvals tab in the Embedded Widget; Repix lists pending Tier 2 requests matching their CRM roles (never their own requests) and, upon approval, executes the pending action on the CRM with `X-Repix-Approved-By` attribution.

## Requirements _(mandatory)_

- **FR-001**: All sessions, runs, and action executions MUST be scoped by `tenant_id` derived strictly from the registered `ExternalSystem.publicKey` — never trusting client-supplied `tenantId`.
- **FR-002**: `server_act_as` MUST verify HS256 Host JWT signature and expiration (`<= 10 min`) using the system's decrypted `jwtSigningSecret`.
- **FR-003**: The Planner Loop MUST be bounded to at most 5 steps, strip `serverBoundParams` from LLM tool schemas, filter tools pre-LLM via `filterPermittedActions`, and NEVER execute a write tool inside the LLM loop.
- **FR-004**: Any inline parameter edit during Tier 1 confirmation MUST re-apply `serverBoundParams` and re-evaluate `evaluateActionPolicy`.
- **FR-005**: SSE streaming (`POST /api/v1/copilot/runs/stream`) MUST emit typed `CopilotSseEvent` frames (`run.started`, `step.lookup`, `step.local_fetch`, `run.clarification`, `run.action_proposed`, `run.approval_pending`, `run.message_delta`, `run.completed`, `run.error`).
