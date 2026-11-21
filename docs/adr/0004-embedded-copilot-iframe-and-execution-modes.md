# ADR-0004: Embedded Copilot Iframe Isolation & Progressive 3-Level Execution Modes

- **Status:** Accepted
- **Date:** 2026-11-20
- **Context:** Constitution §I (Tenant Isolation), §II (Security & Privacy), §VI (Human Control), §IX (RTL & Accessibility), and `docs/embedded-copilot/02-decisions-and-contracts.md`

## Context

Repix's Embedded AI Copilot (`015`–`018`) will be embedded inside arbitrary third-party customer web applications and Custom CRMs built on diverse stacks (Laravel Blade, Livewire, React, Angular, Vue, ASP.NET Core, Spring Boot).

Two foundational architectural choices govern security, compatibility, and onboarding friction:

1. **Widget Isolation Mechanism:** How the embedded assistant renders and communicates inside arbitrary host web applications without CSS collisions or credential theft.
2. **Host Integration & Execution Modes:** How Repix authenticates host employees and executes actions on customer APIs across customers ranging from zero-backend-code trials to strict enterprise deployments.

## Evaluation

### 1. Widget Rendering & Isolation

| Criterion                 | Isolated `<iframe>` + Thin `<script>` Loader (~5KB) + `postMessage` Bridge                                                     | Shadow DOM Web Component                                                          | React-only Component SDK                 |
| :------------------------ | :----------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :--------------------------------------- |
| **Stack compatibility**   | **Universal** (Blade, Razor, Thymeleaf, jQuery, Angular, Vue, React).                                                          | Good, but relies on host CSP & DOM quirks.                                        | React apps only.                         |
| **Token & XSS isolation** | **Strongest (Browser Origin Boundary).** Repix session state stays on Repix's origin; host third-party scripts cannot read it. | Same origin as host page; compromised host script can read widget memory/storage. | Same origin as host page.                |
| **CSS & RTL safety**      | **100% isolated.** Legacy Bootstrap/Tailwind styles cannot break Arabic RTL layout or Repix design tokens.                     | Good isolation, occasional inherited font/root CSS leaks.                         | High risk of CSS clashes.                |
| **Instant updates**       | **Yes** — widget UI deploys from Repix without customer rebuilds.                                                              | Requires loader/bundle updates.                                                   | Requires npm upgrades by every customer. |

### 2. Progressive Execution Modes

Requiring backend `.env` secrets and custom middleware before a prospect can even test the Copilot creates high onboarding friction. Conversely, running exclusively in the browser cannot support asynchronous manager approvals (Tier 2) or future customer-facing WhatsApp AI actions.

## Decision

1. **Widget Architecture (`packages/embed-sdk`):**
   - Deliver a lightweight host loader (`<script>`, ~5KB gzipped, built via Vite library mode) plus an optional thin React wrapper (`<RepixCopilot />`).
   - Render all Copilot UI (Chat, `Cmd+K` Command Palette, Action Confirmation Cards, Role-Aware Manager Approvals Tab) inside a cross-origin **`<iframe>`** hosted by Repix with full Arabic RTL & English LTR support.
   - Communicate strictly via a typed `postMessage` RPC protocol shared in `@repix/contracts`, enforcing explicit `event.origin` validation on every message in both directions.
2. **Progressive 3-Level Execution Architecture (`ExecutionTransport`):**
   Support three selectable `executionMode` options per `ExternalSystem` while keeping the `ActionCatalog`, `PolicyEngine`, `CopilotOrchestrator`, and Widget UI identical:
   - **Level 1 — `BROWSER_PROXY` (Zero Backend Code):** The host loader executes allowlisted, same-origin `fetch()` calls using the employee's existing browser session cookie + CSRF token. Security invariants: the loader MUST reject any cross-origin URL or path outside the tenant's signed allowlist, MUST require explicit user confirmation before any write, and MUST run `OutputRedactor` client-side before returning data to Repix.
   - **Level 2 — `USER_TOKEN_PASSTHROUGH` (Zero Backend Code — Server-to-Server):** For Bearer/JWT/Sanctum APIs, the widget passes the employee's existing access token ephemerally in memory (NEVER persisted to PostgreSQL, NEVER logged). Repix verifies real user identity and roles by calling the system's configured `identityEndpoint` (e.g., `GET /api/me`) via `SafeHttpTransport` before planning or executing.
   - **Level 3 — `SERVER_ACT_AS` (Enterprise Standard):** Host backend signs a short-lived Host JWT (`<= 10 min`, `HS256`/`RS256`); Repix calls customer APIs via `SafeHttpTransport` with `Authorization: Bearer <service_key>`, `X-Repix-Act-As-User`, `X-Repix-Timestamp` (±300s anti-replay), `X-Repix-Idempotency-Key`, and `X-Repix-Signature` (HMAC-SHA256). Unlocks `Server-Bound Parameters`, Tier 2 async background manager approvals, and future WhatsApp AI action reuse.
3. **SSRF & Safe Egress:** All server-side outbound HTTP calls (Level 2 & Level 3) MUST route through `SafeHttpTransport` with DNS IP validation blocking private/loopback/link-local/metadata ranges, manual redirect rejection, HTTPS enforcement in production, strict timeouts, and response size caps.
4. **Streaming Transport:** Use **Server-Sent Events (SSE)** for live Copilot planning/lookup updates and confirmation cards, paired with lightweight polling for the Approvals badge (avoiding WebSocket infrastructure complexity per Constitution §VII).

## Consequences

- **Positive:** Prospects can embed and test Repix inside any Laravel/Node/.NET/Spring CRM in 5 minutes using Level 1 (`BROWSER_PROXY`) with zero backend changes, then progressively upgrade to Level 2 or Level 3 without re-configuring their Action Catalog.
- **Trade-off:** Level 1 (`BROWSER_PROXY`) intentionally cannot execute asynchronous background jobs after the employee closes their browser and cannot power WhatsApp customer chats; the UI clearly documents these capability tiers when selecting `executionMode`.
