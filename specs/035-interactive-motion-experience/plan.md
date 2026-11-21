# Implementation Plan: 035 — Interactive Motion Experience & AI Pipeline Visuals

- **Styles (`apps/web/src/styles/globals.css`):** Add GPU-accelerated keyframes (`repix-flip-fade-in`, `repix-scan-beam`, `repix-flow-stroke`, `repix-pulse-ring`), hatched underlay class (`.repix-hatched-surface`), and `@media (prefers-reduced-motion: reduce)` overrides.
- **UI Primitives (`apps/web/src/components/ui/`):**
  - `flip-fade-text.tsx` + `flip-fade-text.test.tsx`
  - `wave-grid-canvas.tsx`
  - `agent-pipeline-card.tsx` + `agent-pipeline-card.test.tsx`
- **Feature Integrations:**
  - `apps/web/src/lib/i18n/domains/copilot.ts`: AR/EN ticker phrases and pipeline node labels.
  - `apps/web/src/app/router.tsx`: `FlipFadeText` in `SessionBootstrapScreen`.
  - `apps/web/src/features/auth/auth-card-layout.tsx`: `WaveGridCanvas` backdrop + `FlipFadeText` capability ticker.
  - `apps/web/src/features/workspace/workspace-overview-page.tsx`: `AgentPipelineCard` in AI-first launch hero.
  - `apps/web/src/features/workspace/workspace-analytics-grid.tsx`: hatched spring-lift KPI cards with scanning beam.
  - `apps/web/src/features/assistant/assistant-page.tsx`: live `FlipFadeText` thinking bubble while `portal.running`.
- **Verification:** `pnpm format && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
