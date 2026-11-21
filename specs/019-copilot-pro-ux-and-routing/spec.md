# Feature Specification: Copilot Pro UX, Smart Tool Routing & Zero-Friction Onboarding

**Feature Branch:** `019-copilot-pro-ux-and-routing`
**Created:** 2026-11-21
**Status:** In Implementation
**Dependencies:** `015-action-catalog-egress`, `017-copilot-runtime-sse`, `018-embedded-copilot-widget`

## 1. Problem Statement

With MVP features `014`–`018` verified live against a real multi-role Laravel + React CRM (Amazon Marine CRM) and live Google Gemini API, four scale and UX gaps block enterprise multi-client adoption:

1. **Catalog Scale:** Real CRMs expose 50–200 API operations. Passing every enabled action to the LLM degrades tool-selection accuracy, increases token costs, and slows response latency.
2. **Client Onboarding Friction:** Many SMB and mid-market clients maintain a Postman Collection instead of a formal OpenAPI 3.x document, and React/SPA teams need a single drop-in snippet that mounts Copilot across every authenticated screen.
3. **Page Awareness Everywhere:** Host apps should automatically keep the Copilot synchronized with the user's current route and active entity across SPA navigations without manual boilerplate on every page.
4. **Confirmation & Guidance Polish:** Tier 1 confirmation cards currently render every parameter as a plain text input regardless of JSON Schema `enum`, `format`, `type`, or human-readable labels, and unsupported requests need concise, permission-aware capability suggestions.

## 2. User Stories & Acceptance Criteria

### US-1: Smart Tool Router & Permission-Aware Capability Hints (P1)

- **As a** CRM user in a workspace with 50+ enabled actions,
- **I want** Repix Copilot to stay fast and accurate by automatically routing only the most relevant permitted tools to the LLM based on my prompt, current CRM route, active entity, and recent session tools.
- **Acceptance Criteria:**
  - Pre-LLM RBAC filtering (`filterPermittedActions`) ALWAYS executes **before** tool routing so unauthorized actions can never enter the routed set.
  - When permitted actions ≤ 16, all permitted actions are passed directly.
  - When permitted actions > 16, a deterministic, sub-millisecond router selects up to 16 tools scored by route overlap, active entity overlap, Arabic/English bilingual intent tokens, recent session tools, and read-discovery tie-breakers.
  - System prompt instructs the LLM to politely explain unsupported requests and suggest 2–3 closest available actions from the user's permitted tool list.

### US-2: Schema-Driven Smart Confirmation Form & Context-Aware Starters (P1)

- **As a** CRM employee reviewing a proposed write action,
- **I want** the Action Confirmation Card to display human-friendly labels, dropdowns for `enum` fields, date pickers for date fields, numeric inputs for numbers, checkboxes for booleans, and multiline textareas for notes/content.
- **Acceptance Criteria:**
  - `CopilotActionProposalDto` includes optional `previewSchema` (stripped of server-bound parameters).
  - Confirmation form renders `<select>` for `enum`, `<input type="date">` / `datetime-local` for date formats, `<input type="number">` for numbers, toggle/checkbox for booleans, and `<textarea>` for long text fields.
  - Empty-state quick-starter chips adapt dynamically to `pageContext.route` (e.g., clients, tasks, shipments).

### US-3: Everywhere-in-App SPA Auto-Route Tracking & Navigation (`@repix/copilot-widget`) (P1)

- **As a** host CRM developer,
- **I want** mounting `RepixCopilot.init()` once in my authenticated root layout to automatically track SPA route transitions (`pushState`, `replaceState`, `popstate`, `hashchange`) and support `resolvePageContext` + `onNavigate`.
- **Acceptance Criteria:**
  - `autoTrackRoute` defaults to `true` and pushes `REPIX_CONTEXT_UPDATE` whenever the host SPA navigates.
  - `destroy()` cleanly restores patched History API methods and removes all listeners.
  - `REPIX_NAVIGATE` postMessage invokes `options.onNavigate(path)` only for trusted widget origin and safe relative paths (`/`).

### US-4: Postman Collection v2.1 Import & React SPA Drop-In Snippet (P2)

- **As a** Repix workspace admin connecting a new client system,
- **I want** to paste either an OpenAPI 3.x spec (JSON/YAML) OR a Postman Collection v2.0/v2.1 JSON into Action Studio, and copy a ready-to-paste React SPA layout snippet.
- **Acceptance Criteria:**
  - `parseOpenApiSpecToActions` detects Postman Collection v2.0/v2.1 JSON, flattens nested folders, normalizes `:id` / `{{id}}` path params to `{id}`, extracts query/body schemas, assigns safe default risk tiers (`GET→Tier 0`, `POST/PUT/PATCH→Tier 1`, `DELETE→Tier 2`), and sets `isEnabled: false`.
  - Action Studio Setup Snippets include a `react_spa` tab generating a complete React `useEffect` mount snippet with `autoTrackRoute: true`, Bearer header hook, and actor context.

## 3. Non-Functional & Security Requirements

- Zero Prisma schema migrations required; 100% backward-compatible with `014`–`018`.
- Strict TypeScript, zero `any`, zero `console.*`, zero `dangerouslySetInnerHTML`, `oxlint --deny-warnings` clean.
- Pre-LLM RBAC and server-bound parameter stripping remain strictly enforced prior to tool routing and `previewSchema` serialization.
