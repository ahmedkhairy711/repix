# Implementation Plan: 036 — Cinematic Animated Splash, Smooth Transitions & Guided First-Run Journey

- **Styles (`apps/web/src/styles/globals.css`):** Add `AnimatedSplash` keyframes (`repix-splash-breathe`, `repix-splash-zoom-out`, `repix-splash-cover-out`, `repix-splash-app-in`), `repix-page-transition`, `repix-dialog-in`, `repix-gradient-flow`, `repix-highlight-sweep`, and View Transition theme-wipe rules, all guarded by `@media (prefers-reduced-motion: reduce)`.
- **Primitives (`apps/web/src/components/ui/`):**
  - `animated-splash.tsx` + `animated-splash.test.tsx`
  - `counting-number.tsx` + `counting-number.test.tsx`
  - `motion-text.tsx` (`GradientText`, `HighlightText`)
  - Upgrade `theme-toggle.tsx` (View Transitions circular reveal) and `confirm-dialog.tsx` (spring blur entrance).
- **Guided First-Run UX & Wiring:**
  - `apps/web/src/features/workspace/quick-start-journey-card.tsx` + `quick-start-journey-card.test.tsx`
  - `apps/web/src/app/app.tsx` & `apps/web/src/app/router.tsx`: wrap routes in `AnimatedSplash`.
  - `apps/web/src/features/workspace/workspace-shell-page.tsx`: `repix-page-transition` on `<main key={pathname}>`.
  - `apps/web/src/features/workspace/workspace-analytics-grid.tsx`: `CountingNumber` on KPI figures + pass live counts or render `QuickStartJourneyCard` right on `/app`.
  - `apps/web/src/features/auth/auth-card-layout.tsx`: `GradientText` accent on brand headline.
  - `apps/web/src/lib/i18n/domains/copilot.ts`: AR/EN copy for guided first-run journey.
- **Verification:** `pnpm format && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
