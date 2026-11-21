# Implementation Plan: 025 — Workspace Overview Analytics & Live Channel Onboarding

## Architecture

- **Contracts (`packages/contracts/src/business.ts`)**: Add `WorkspaceOverviewAnalyticsDto`.
- **API (`apps/api/src/modules/businesses/`)**:
  - Update `BusinessesService.getOnboardingStatus` to query `prisma.channel.count({ where: { tenantId: workspaceId, status: { not: 'disconnected' } } })`.
  - Add `WorkspaceAnalyticsService` (`workspace-analytics.service.ts`) with a single parallel `Promise.all` aggregation over `conversation`, `message`, `lead`, `channel`, `knowledgeEntry`, `externalSystem`, `actionDefinition`, `actionExecution`, and `approvalRequest`.
  - Expose `GET /workspaces/:workspaceId/overview-analytics` in `BusinessesController`.
- **Web (`apps/web/src/features/workspace/` & `apps/web/src/features/business/`)**:
  - Extend `businessApi.getOverviewAnalytics(workspaceId, days, signal)`.
  - Create custom hook `use-workspace-analytics.ts`.
  - Create presentational component `workspace-analytics-grid.tsx` (≤ 260 lines).
  - Update `workspace-overview-page.tsx` to link `channels` → `/app/channels` and mount `<WorkspaceAnalyticsGrid />`.
  - Add EN/AR strings to `apps/web/src/lib/i18n/domains/business.ts`.

## Verification

- API E2E test (`apps/api/test/workspace-analytics.e2e-spec.ts` + updated `business-profile.e2e-spec.ts`) covering real counts, `7d`/`30d` windowing, and cross-tenant `403` isolation.
- Web unit tests (`apps/web/src/features/workspace/workspace-overview-page.test.tsx` + updated `app.test.tsx`).
- Full `pnpm check` + live Postgres E2E gate.
