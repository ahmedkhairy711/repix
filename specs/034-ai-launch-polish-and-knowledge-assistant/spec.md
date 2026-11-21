# Feature Specification: 034 — AI-First Launch Polish & Built-in Workspace Knowledge Assistant

## Problem Statement

When Repix launches in AI Assistant-first mode (`VITE_ENABLE_MESSAGING_CHANNELS=false`), live production testing revealed four high-leverage friction points:

1. **Zero-system dead end in `/app/assistant`:** A newly signed-up workspace with `0` connected external CRMs sees only an empty card telling them to configure Action Studio instead of being able to test Repix AI immediately.
2. **Legacy WhatsApp/Messenger copy leakage:** `/login` and `/app` still show messaging-channel copy and an Inbox replies (`0`) KPI card even when messaging channels are intentionally hidden.
3. **Cold-start loading ambiguity:** On Render Free tier, the first session check after inactivity can take 5–15 seconds; users see only a static "Loading session…" text with no context.
4. **API headers & web metadata hygiene:** `@repix/api` exposes `x-powered-by: Express` and lacks baseline response security headers; `apps/web/index.html` lacks OpenGraph/Twitter preview metadata.

## Requirements

1. **Built-in Workspace Knowledge Assistant (`POST /api/v1/workspaces/:workspaceId/copilot/knowledge-chat`):**
   - Authenticated workspace members (`owner`, `admin`, `agent`) can chat directly with Repix AI grounded strictly in their workspace's approved Knowledge Entries and Business Profile without connecting any external CRM.
   - Strict tenant isolation: queries only `tenant_id = activeWorkspace.id` approved entries; cross-tenant calls return `403`.
   - Returns `{ reply, citations, grounded, provider, model }`.
   - If the workspace has zero approved knowledge entries and no business profile details yet, returns a clear AR/EN onboarding reply directing the user to `/app/knowledge` or `/app/copilot` without failing or fabricating information.
   - In `/app/assistant`, the built-in Workspace Knowledge Assistant is always available in the selector and selected by default when no external systems are connected, with clickable starter prompt chips and grounded citation pills.
2. **AI-First Launch Copy & Overview KPIs:**
   - When `MESSAGING_CHANNELS_ENABLED === false`, `/login` and `/app` use AI-Assistant-focused Arabic & English copy and replace the Inbox-replies card with a Knowledge Base / AI Assistant readiness card.
3. **Cold-Start Friendly Bootstrap UX:**
   - `SessionBootstrapScreen` reveals a calm bilingual hint if loading exceeds 4 seconds.
4. **Security Headers & Metadata:**
   - Disable `x-powered-by` and emit `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer` on `@repix/api`.
   - Add OpenGraph and Twitter metadata to `apps/web/index.html`.
