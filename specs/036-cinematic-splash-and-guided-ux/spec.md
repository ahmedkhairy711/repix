# Feature Specification: 036 — Cinematic Animated Splash, Smooth Transitions & Guided First-Run Journey

## Problem Statement

First impressions and time-to-first-value determine whether a B2B user activates or drops off:

1. Initial session bootstrap should feel cinematic and intentional (breathe → anticipation pull-back → zoom-through reveal) rather than a plain spinner.
2. Navigating between workspace sections, switching themes, opening dialogs, and viewing KPI counters should feel smooth and fluid.
3. Brand-new users landing on `/app` need an unmistakable, interactive 3-step guided path that takes them by the hand to add knowledge, try Repix AI Assistant immediately, and optionally connect their CRM.

## Requirements

1. **`AnimatedSplash` (`apps/web/src/components/ui/animated-splash.tsx`):**
   - Vector `<RepixMark />` breathes while `ready === false` alongside `<output>` `FlipFadeText` status and 4-second cold-start hint.
   - When `ready` transitions to `true`, performs anticipation pull-back (`scale 0.84`) followed by a zoom-through fly-by (`scale 14` + fade) while the app underneath settles from `scale 1.04` to `1.0`.
   - Respects `prefers-reduced-motion` (simple gentle fade).
2. **Smooth Page, Theme & Dialog Transitions:**
   - Workspace route transitions use GPU-accelerated blur-slide-fade (`repix-page-transition`) in `WorkspaceLayout`.
   - `ThemeToggleButton` uses native `document.startViewTransition` circular reveal radiating from click coordinates (with graceful fallback).
   - `ConfirmDialog` uses spring scale-blur entrance with frosted backdrop.
3. **`CountingNumber`, `GradientText`, `HighlightText`:**
   - Animate KPI metrics smoothly from `0` in `WorkspaceAnalyticsGrid`.
   - RTL-safe animated ink highlight and flowing gradient text primitives for hero & guided-journey emphasis.
4. **`QuickStartJourneyCard` (Guided First-Run Experience):**
   - Interactive 3-step guided path on `/app` Overview (`Add 1 Knowledge Entry` → `Try Repix AI Assistant` → `Connect Your CRM`), automatically reflecting live workspace analytics (`approvedCount`, `connectedSystemsCount`), with a highlighted glowing CTA to try the assistant immediately and per-workspace dismiss persistence.
