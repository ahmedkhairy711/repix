# Web Feature Modules (`@repix/web`)

Vertical feature slices corresponding to Execution Plan v2 §13 live under `apps/web/src/features/<feature>/`:

- `auth/` — Sign in, sign up, session recovery
- `onboarding/` — Create workspace, business setup & onboarding checklist
- `dashboard/` — Actionable operational overview (new/open conversations, leads, AI vs human, channel health, usage alerts)
- `inbox/` — Unified Inbox list, filters, conversation timeline, composer, assignment & AI handoff controls
- `contacts/` — Channel-linked customer directory
- `leads/` — Lead list, pipeline status, notes & linked conversation summary
- `knowledge/` — Business facts, FAQs, services/prices & hours editor
- `ai/` — AI toggle controls & pre-activation test playground
- `channels/` — WhatsApp & Messenger connection setup, health & reconnect flows
- `team/` — Workspace members & roles (`owner`, `admin`, `agent`)
- `usage/` — Plan limits, message/AI consumption & cost visibility
- `integrations/` — Outbound CRM webhook configuration & delivery logs
- `settings/` — Workspace profile, language (`ar`/`en`) & timezone settings
- `admin/` — Internal Platform Admin console

## Dependency Rule

`features/<feature>/*` MAY import from `@/components/*`, `@/hooks/*`, `@/lib/*`, and `@repix/contracts`.
`features/<feature-a>/*` MUST NOT import internal files from `features/<feature-b>/*`.
