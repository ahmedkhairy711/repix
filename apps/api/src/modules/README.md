# Backend Domain Modules (`@repix/api`)

Each folder in `apps/api/src/modules/` is an encapsulated NestJS domain module in the Repix modular monolith (Execution Plan v2 §7.1).

> **Spec-First Rule:** Only `health/` exists at bootstrap. Create domain modules when implementing their approved Spec Kit plan (`specs/NNN-*`).

## Planned Module Map

| Module Folder       | Spec ID         | Responsibility                                                                                   |
| :------------------ | :-------------- | :----------------------------------------------------------------------------------------------- |
| `health/`           | Bootstrap       | Liveness (`/api/v1/health`) and readiness probes                                                 |
| `auth/`             | `001` (F01)     | Sign-up, sign-in, session/token issuance & revocation                                            |
| `users/`            | `001` (F01)     | User identity profile                                                                            |
| `tenants/`          | `001` (F01)     | Workspace lifecycle & isolation boundary                                                         |
| `memberships/`      | `002` (F02)     | `tenant_members` RBAC (`owner`, `admin`, `agent`) & invitations                                  |
| `businesses/`       | `003` (F03)     | Business profile, locale, timezone, onboarding state                                             |
| `channels/`         | `006` (F04–F06) | `ChannelProvider` contracts, encrypted credentials, `providers/whatsapp` & `providers/facebook`  |
| `webhook-events/`   | `007` (F07)     | Signature verification, raw event persistence, idempotency & BullMQ dispatch                     |
| `conversations/`    | `009` (F08)     | Contacts, conversations (`open`, `pending`, `closed`, version) and messages with delivery status |
| `inbox/`            | `009` (F09)     | Unified Inbox read queries, filters, search & manual agent reply orchestration                   |
| `knowledge-base/`   | `010` (F10)     | Verified business facts, FAQs, services/prices, hours & policies                                 |
| `ai/`               | `011` (F11)     | Grounded retrieval, safety/fallback policy, test playground & `ai_runs` telemetry                |
| `assignments/`      | `012` (F12)     | Agent assignment, human takeover, AI stop/resume & handoff history                               |
| `leads/`            | `013` (F13)     | Lead capture, deduplication, pipeline statuses & `lead_activities`                               |
| `usage/`            | `014` (F14)     | Per-tenant usage metering, cost estimates & plan limit enforcement                               |
| `admin/`            | `015` (F15)     | Audited Platform Admin operational health & tenant support endpoints                             |
| `crm-integrations/` | `016` (F16)     | Generic signed & idempotent outbound webhooks (`lead.created`)                                   |
| `subscriptions/`    | `017` (F17)     | Plans & tenant subscription state                                                                |
| `notifications/`    | Cross-cutting   | In-app / operational alerts (usage thresholds, channel health)                                   |
| `audit/`            | Cross-cutting   | Immutable `audit_logs` for privileged and security-sensitive actions                             |
