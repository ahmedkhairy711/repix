# Repix — Product Brief

> English companion to [`execution-plan.md`](./execution-plan.md) (v2.0, Arabic). Use both alongside [`.specify/memory/constitution.md`](../../.specify/memory/constitution.md) when running `/speckit-specify`.

## Product Promise

**Conversations into Customers.**
Repix is a multi-tenant B2B SaaS platform helping Egyptian SMEs manage **WhatsApp Business (official Cloud API)** and **Facebook Messenger** conversations in one Unified Inbox, answer recurring questions safely from verified business knowledge, capture leads, and hand conversations cleanly to human agents.

**What Repix is NOT in MVP:** Not a full CRM, not a bulk campaign/broadcast tool, not an ungrounded chatbot, and not a generic workflow builder.

## MVP Scope Summary

- **A. Auth & Workspace:** Sign up/in, create tenant workspace, business profile (name, description, language, timezone, contact details), team memberships (`owner`, `admin`, `agent`).
- **B. Channel Connections:** Official Facebook Page/Messenger & WhatsApp Business Cloud API connections, encrypted credentials, connection health, last successful event, reconnect surface (no promise of unverified self-serve Meta onboarding before Meta App Review).
- **C. Unified Inbox:** Conversation list, channel & status badges (`open`, `pending`, `closed`), chronological timeline, manual text replies, sender attribution (`contact`, `agent`, `ai`, `system`), delivery/failure visibility, agent assignment, per-conversation AI toggle.
- **D. Contacts & Leads:** Channel-linked contacts, lead capture with service/interest, statuses (`new`, `contacted`, `qualified`, `won`, `lost`), agent notes, conversation link, duplicate-lead prevention.
- **E. Business Knowledge:** Structured business facts, FAQs, services/products & prices, hours/branches, policies, freshness metadata, and pre-activation AI test playground.
- **F. Grounded AI Assistant:** Answers strictly from approved tenant knowledge; asks clarifying questions when ambiguous; never invents prices, slots, stock, or medical advice; clear fallback + handoff; full `ai_runs` audit & cost metadata.
- **G. Human Handoff:** Agent takeover stops AI immediately, records assignment audit trail, guards against stale queued AI jobs via state/version checks, and requires explicit manual AI re-enable.
- **H. Usage, Ops & Generic CRM Webhook:** Per-tenant metering (messages, AI runs, tokens/cost estimates, leads), plan limits & alerts, internal Platform Admin health view, and signed/idempotent `lead.created` outbound webhook.

## Feature Spec Backlog (`specs/NNN-*`)

| Spec ID     | Feature                                  | Priority |
| :---------- | :--------------------------------------- | :------- |
| `001` (F01) | Authentication & Workspace               | P0       |
| `002` (F02) | Tenant Membership & RBAC                 | P0       |
| `003` (F03) | Business Profile & Onboarding            | P0       |
| `004` (F04) | Channel Provider Contracts               | P0       |
| `005` (F05) | WhatsApp Cloud API POC & Integration     | P0       |
| `006` (F06) | Facebook Messenger POC & Integration     | P0       |
| `007` (F07) | Webhook Event Ingestion & Queue          | P0       |
| `008` (F08) | Contacts & Conversations Core            | P0       |
| `009` (F09) | Unified Inbox & Manual Reply             | P0       |
| `010` (F10) | Business Knowledge Base                  | P0       |
| `011` (F11) | AI Answering & Safety Policy             | P0       |
| `012` (F12) | Human Handoff & Assignment               | P0       |
| `013` (F13) | Leads & Activities                       | P0       |
| `014` (F14) | Usage Metering & Limits                  | P1       |
| `015` (F15) | Platform Admin & Operational Health      | P1       |
| `016` (F16) | CRM Webhook Integration (`lead.created`) | P1       |
| `017` (F17) | Subscription Billing                     | P2       |
| `018` (F18) | Advanced Analytics & Workflows           | P2       |

**First Vertical Slice Target:** Single tenant → one verified channel → inbound message → Unified Inbox conversation → manual agent reply → Lead creation (before enabling automated AI replies).
