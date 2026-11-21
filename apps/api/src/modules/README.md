# Backend Domain Modules (`@repix/api`)

Each folder in `apps/api/src/modules/` is an encapsulated NestJS domain module in the Repix modular monolith (Execution Plan v2 §7.1).

> **Spec-First Rule:** Only `health/` exists at bootstrap. Create domain modules when implementing their approved Spec Kit plan (`specs/NNN-*`).

## Planned Module Map

| Module Folder       | Spec ID               | Responsibility                                                                                                                               |
| :------------------ | :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| `health/`           | Bootstrap             | Liveness (`/api/v1/health`) and readiness probes                                                                                             |
| `auth/`             | `001` (F01)           | Sign-up, sign-in, session/token issuance & revocation                                                                                        |
| `users/`            | `001` (F01)           | User identity profile                                                                                                                        |
| `tenants/`          | `001` (F01)           | Workspace lifecycle & isolation boundary                                                                                                     |
| `memberships/`      | `002` (F02)           | `tenant_members` RBAC (`owner`, `admin`, `agent`) & invitations                                                                              |
| `businesses/`       | `003` (F03)           | Business profile, locale, timezone, onboarding state                                                                                         |
| `channels/`         | `006` (F04–F06)       | `ChannelProvider` contracts, encrypted credentials, `providers/whatsapp` & `providers/facebook`                                              |
| `webhook-events/`   | `007` (F07)           | Signature verification, raw event persistence, idempotency & BullMQ dispatch                                                                 |
| `conversations/`    | `009`–`010` (F08–F09) | Contacts, conversations, messages, inbox reads, and queued agent replies                                                                     |
| `knowledge/`        | `013` (F10)           | Approved services/prices, FAQs, policies, branches, closed days; match preview / retriever                                                   |
| `ai/`               | `014` (`ADR-0003`)    | Multi-provider `AiProvider` (Gemini/OpenAI/Anthropic), Managed & BYO-Key config, FinOps metering, quotas & Arabic/English tool-calling evals |
| `action-executor/`  | `015` (`ADR-0004`)    | `ExecutionTransport` (`SafeHttpTransport`, `BrowserProxyTransport`), SSRF guard, HMAC `Act-As` signing, `OutputRedactor`                     |
| `action-catalog/`   | `015` (`ADR-0004`)    | `ExternalSystem` (3 progressive execution modes), `ActionDefinition` CRUD, OpenAPI 3.x importer (disabled by default)                        |
| `policy-engine/`    | `016` (`ADR-0004`)    | Deterministic RBAC pre-LLM filter, `ActionPolicyRule` escalation, SHA-256 confirmation tokens, Tier 2 `ApprovalRequest` lifecycle            |
| `copilot/`          | `017` (`ADR-0004`)    | Multi-mode identity verification (Host JWT / User Token / Browser Proxy), 5-step planner loop, SSE stream & widget manager approvals         |
| `assignments/`      | `012` (F12)           | Agent assignment, human takeover, AI stop/resume & handoff history                                                                           |
| `leads/`            | `012` (F13)           | Leads from conversations, statuses, notes, and activity history                                                                              |
| `usage/`            | `014` (F14)           | Per-tenant usage metering, cost estimates & plan limit enforcement                                                                           |
| `admin/`            | `015` (F15)           | Audited Platform Admin operational health & tenant support endpoints                                                                         |
| `crm-integrations/` | `016` (F16)           | Generic signed & idempotent outbound webhooks (`lead.created`)                                                                               |
| `subscriptions/`    | `017` (F17)           | Plans & tenant subscription state                                                                                                            |
| `notifications/`    | Cross-cutting         | In-app / operational alerts (usage thresholds, channel health)                                                                               |
| `audit/`            | Cross-cutting         | Immutable `audit_logs` for privileged and security-sensitive actions                                                                         |
