# Implementation Plan: 019-copilot-pro-ux-and-routing

## 1. Architecture Overview

All four pillars extend existing bounded modules without introducing new services, dependencies, or database migrations:

| Package                 | Files                                                                                            | Changes                                                                                                                                                                              |
| :---------------------- | :----------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@repix/contracts`      | `packages/contracts/src/copilot.ts`                                                              | Add optional `previewSchema?: Record<string, unknown>` to `CopilotActionProposalDto` and `{ type: 'REPIX_NAVIGATE'; path: string }` to `WidgetToHostMessage`.                        |
| `@repix/api`            | `apps/api/src/modules/copilot/tool-router.ts` (+ `.spec.ts`)                                     | Deterministic bilingual AR/EN tool scorer & selector (max 16 tools when catalog > 16).                                                                                               |
| `@repix/api`            | `apps/api/src/modules/copilot/copilot-orchestrator.service.ts`                                   | Integrate `routePermittedActions` after `filterPermittedActions`, enrich system prompt with capability-hint & formatting guidance, include `previewSchema` in `run.action_proposed`. |
| `@repix/api`            | `apps/api/src/modules/action-catalog/openapi-importer.ts` (+ `.spec.ts`)                         | Add Postman Collection v2.0/v2.1 JSON auto-detection & recursive parser alongside OpenAPI 3.x.                                                                                       |
| `@repix/copilot-widget` | `packages/embed-sdk/src/loader.ts` (+ `.test.ts`)                                                | Add `autoTrackRoute` (default `true`), `resolvePageContext`, `onNavigate`, History API observer with clean teardown, and trusted `REPIX_NAVIGATE` handler.                           |
| `@repix/web`            | `apps/web/src/features/copilot-embed/copilot-embed-page.tsx` (+ `.test.tsx`)                     | Schema-driven Smart Confirmation Form (`enum` select, date/number/boolean/textarea inputs, localized/humanized labels & required marker) + route-aware starter chips.                |
| `@repix/web`            | `apps/web/src/features/action-studio/setup-snippets.ts`, `action-studio-page.tsx`, `messages.ts` | Add `react_spa` drop-in snippet + update importer UI copy to highlight OpenAPI 3.x + Postman v2.1 support.                                                                           |

## 2. Verification Strategy

1. Unit tests for `tool-router.spec.ts` (Arabic/English routing, route boost, active entity boost, session continuity, max-16 cap, RBAC invariant).
2. Unit tests in `openapi-importer.spec.ts` for nested Postman v2.1 collections (`:id` & `{{id}}` normalization, query/body schema inference, risk tiers, `isEnabled: false`).
3. Unit tests in `packages/embed-sdk/src/loader.test.ts` for `autoTrackRoute` (`pushState` + `popstate` + cleanup on `destroy`) and `onNavigate` safety checks.
4. Unit tests in `apps/web/src/features/copilot-embed/copilot-embed-page.test.tsx` for schema-driven `<select>` / date / required inputs and route-aware starter chips.
5. Full monorepo CI gate: `pnpm format && DATABASE_URL="postgresql://repix:repix@localhost:5433/repix_test?schema=public" pnpm check`.
