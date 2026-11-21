# Tasks: 025 — Workspace Overview Analytics & Live Channel Onboarding

- [x] T001: Add `WorkspaceOverviewAnalyticsDto` to `packages/contracts/src/business.ts` and rebuild `@repix/contracts`.
- [x] T002: Activate live `Channels` onboarding step in `BusinessesService.getOnboardingStatus`.
- [x] T003: Implement `WorkspaceAnalyticsService` and `GET /workspaces/:workspaceId/overview-analytics` endpoint in `BusinessesController`.
- [x] T004: Add API E2E tests in `business-profile.e2e-spec.ts` covering live counts, channels onboarding, and cross-tenant `403` isolation.
- [x] T005: Add `businessApi.getOverviewAnalytics`, `useWorkspaceAnalytics` hook, `WorkspaceAnalyticsGrid` component, and EN/AR i18n keys.
- [x] T006: Integrate `<WorkspaceAnalyticsGrid />` and `/app/channels` link into `WorkspaceOverviewPage`, add unit tests, and verify lint, typecheck, tests, E2E, and build.
