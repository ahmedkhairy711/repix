# Feature Specification: Web Route Code-Splitting & WCAG 2.1 AA Contrast Audit

**Feature Branch**: `feat/knowledge-base` (029-web-code-splitting-and-wcag-audit)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

Two production polish items remain on `@repix/web` before commercial launch:

1. **Bundle size & First Load Performance:** All 14 route pages are currently statically imported in `apps/web/src/app/router.tsx`, producing a single `759.77 kB` JS bundle that triggers Vite's >500 kB chunk warning and forces `/embed/copilot` and `/login` visitors to download the entire dashboard (Action Studio, Inbox, Knowledge Base, Leads, Team, Channels, AI Settings).
2. **WCAG 2.1 AA Color Contrast Sign-Off (`docs/product/decisions.md`):** Automated contrast verification revealed that static status colors (`#22C55E`, `#F59E0B`, `#EF4444`, `#3B82F6`) fail WCAG 2.1 AA (`< 4.5:1`) for text on light `#FFFFFF` and `#F5F1EF` surfaces, and form input borders (`--input`) fall below WCAG 1.4.11 (`3.0:1`).

## Functional Requirements

- **FR-001 (Route-Level Code Splitting):** Convert heavy route pages in `apps/web/src/app/router.tsx` to `React.lazy(...)` with a clean `<Suspense fallback={...}>` boundary using the vector `<RepixMark />` loader, eliminating the >500 kB Vite chunk warning so every emitted JS chunk is well under `500 kB`.
- **FR-002 (WCAG 2.1 AA Light & Dark Tokens):** Convert `--color-success`, `--color-warning`, `--color-error`, and `--color-info` in `apps/web/src/styles/globals.css` to theme-aware semantic tokens (`@theme inline`) that guarantee ≥ `4.5:1` contrast against `#FFFFFF`, `#F5F1EF`, and `#E9E4E0` in Light mode and `#17182B` / `#0F1020` in Dark mode, fix `--destructive` / `--destructive-foreground` to ≥ `4.5:1`, and upgrade `--input` border contrast to ≥ `3.0:1` (WCAG 1.4.11).
- **FR-003 (Automated Contrast Guardrail):** Add a deterministic unit test (`apps/web/src/styles/contrast-audit.test.ts`) that parses the live token values from `globals.css` and asserts WCAG 2.1 AA compliance for all critical Light and Dark foreground/background and input pairs so future edits cannot regress contrast.
- **FR-004 (Documentation Sync):** Update `docs/brand/design-tokens.md` and mark `Final color contrast audit (Light & Dark)` as **Resolved** in `docs/product/decisions.md`.
