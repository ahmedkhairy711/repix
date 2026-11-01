# Implementation Plan: UI Refresh, Motion, Haptics & Removal of Filler UI

**Branch**: `005-ui-refresh` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Remove UI that describes unbuilt features or exists only as decoration, move all icons to Solar, add a motion and haptics layer, and rebuild the five existing screens around one lead element each, using existing color tokens.

## Technical Context

**Language/Version**: TypeScript strict, React 19, Vite 8, Tailwind CSS v4

**Primary Dependencies**: add `@solar-icons/react`; remove `lucide-react`

**Storage**: None

**Testing**: Vitest + Testing Library; rendered screenshots and accessibility gates against a mocked API

**Project Type**: `@repix/web` only

**Constraints**: Existing tokens only, logical CSS properties, vector logo only, 320px minimum, reduced motion respected

**Scale/Scope**: 5 screens, the app shell, and 9 UI primitives. No API, contract, or database changes.

## Constitution Check

- **I. Tenant Isolation**: **PASS** — no data access changes. Role checks in the UI are preserved.
- **II. Security & Privacy**: **PASS** — the sign-in failure message no longer exposes server configuration.
- **V/VI. Grounded AI & Human Control**: **PASS** — removes UI implying AI is running when it is not.
- **VII. Modular Monolith**: **PASS** — one presentation dependency, no new services.
- **VIII. Tests**: **PASS** — unit tests for haptics, listbox, and confirm dialog; workflow tests updated.
- **IX. Accessibility, RTL & Localization**: **PASS** — full keyboard support, reduced motion, Arabic and English.

## Project Structure

```text
apps/web/src/
├── styles/globals.css            # motion tokens, utilities, logo keyframes
├── lib/haptics.ts                # vibration patterns
├── components/ui/
│   ├── icons.ts                  # single Solar import point
│   ├── spinner.tsx
│   ├── listbox.tsx               # replaces select.tsx
│   └── confirm-dialog.tsx
├── components/brand/repix-logo.tsx
└── features/{auth,workspace,team}/
```

Data model and API contracts are not applicable: nothing changes at those layers.
