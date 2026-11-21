# Feature Specification: Embedded Copilot Widget SDK & Action Studio UI

**Feature Branch**: `018-embedded-copilot-widget`
**Created**: 2026-11-20
**Status**: Active
**Input**: Progressive 3-level `<script>` Embed SDK (`packages/embed-sdk`), isolated `/embed/copilot` iframe UI (Chat + Action Confirmation Card + Level 1 Local Fetch Bridge + Role-Aware Manager Approvals Tab), and Repix Admin Action Studio (`/app/copilot`) for managing External Systems, Action Definitions, OpenAPI imports, Policy Rules, Setup Snippets, and Approvals.

## User Scenarios & Testing

### User Story 1 - Host CRM Embed SDK with Level 1-3 Bridge (Priority: P1)

As a CRM administrator or developer, I can embed Repix Copilot into any web app (Laravel, Node.js, .NET, Spring Boot, or static SPA) via a single `<script>` tag or ESM import, open it via a floating button or `Cmd+K` / `Ctrl+K`, and safely bridge identity tokens and Level 1 same-origin browser-proxy requests over origin-validated `postMessage`.

**Acceptance Scenarios**:

1. **Strict Origin Validation**: Host loader ignores any `postMessage` whose `event.origin` does not match the configured Repix widget origin.
2. **Level 1 Safe Local Fetch**: When receiving `REPIX_LOCAL_FETCH_REQUEST`, the loader rejects any absolute URL (`http://`, `https://`, `//`) or path traversal (`..`), executes same-origin `fetch(..., { credentials: 'same-origin' })` with automatic Laravel CSRF token forwarding when present, applies client-side `outputAllowlist` redaction, and returns only redacted fields via `REPIX_LOCAL_FETCH_RESULT`.
3. **Token Handshake & Callbacks**: Loader responds to `REPIX_TOKEN_REQUEST` using the host's `getAuthToken()` or `getBrowserActorContext()` callback and invokes `onActionCompleted` when the widget emits `REPIX_ACTION_COMPLETED`.

### User Story 2 - Isolated Embedded Widget Iframe UI (`/embed/copilot`) (Priority: P1)

As a CRM employee or manager inside the host CRM, I can chat with the Copilot in Arabic (RTL) or English (LTR), watch live SSE lookup steps, inspect and edit parameters on the Action Confirmation Card before confirming writes, complete Level 1 local-fetch steps transparently, and switch to the Manager Approvals tab to approve or reject pending Tier 2 requests without creating a Repix account.

### User Story 3 - Repix Admin Action Studio (`/app/copilot`) (Priority: P1)

As a Repix workspace Owner/Admin, I can connect external systems (choosing Level 1 `browser_proxy`, Level 2 `user_token_passthrough`, or Level 3 `server_act_as`), copy one-time generated secrets, test handshakes, copy framework-specific setup snippets (Laravel, Node.js, .NET, Spring Boot), add actions manually or via OpenAPI 3.x import, enable/disable actions, manage Policy Rules, and approve/reject pending workspace approvals.

## Requirements

- **FR-001**: New workspace package `packages/embed-sdk` (`@repix/copilot-widget`) depends ONLY on `@repix/contracts` (never `@repix/api`, `@nestjs/*`, or `@prisma/*`).
- **FR-002**: Standalone `<script>` bundle (`dist/copilot-widget.v1.js`) exposes `window.RepixCopilot.init(options)` alongside typed ESM exports.
- **FR-003**: `/embed/copilot` route in `@repix/web` is accessible without a Repix session cookie and supports both iframe `postMessage` handshake and direct preview query params (`?publicKey=...`).
- **FR-004**: `/app/copilot` route in `@repix/web` is protected by `WorkspaceRequiredRoute`, shows read-only notice for `agent` role, and uses Repix design tokens, vector `<RepixMark />`, and full Arabic/English i18n.
- **FR-005**: All files follow `kebab-case`, zero `any`, zero `console.*`, and pass `pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`.
