# Tasks: UI Refresh, Motion, Haptics & Removal of Filler UI

**Input**: Design documents from `/specs/005-ui-refresh/`

**Tests**: Required for new primitives and updated workflows (Constitution VIII).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Add `@solar-icons/react` to `apps/web/package.json`
- [x] T002 Create the single icon import module in `apps/web/src/components/ui/icons.ts`

## Phase 2: Foundational

- [x] T003 Add motion tokens, press, hover, enter, skeleton, and reduced-motion rules in `apps/web/src/styles/globals.css`
- [x] T004 [P] Write failing tests, then implement haptics in `apps/web/src/lib/haptics.test.ts` and `apps/web/src/lib/haptics.ts`
- [x] T005 [P] Create the loading indicator in `apps/web/src/components/ui/spinner.tsx`
- [x] T006 Add press feedback, hover states, and tap haptics to `apps/web/src/components/ui/button.tsx`
- [x] T007 [P] Update `apps/web/src/components/ui/card.tsx`, `apps/web/src/components/ui/input.tsx`, `apps/web/src/components/ui/alert.tsx`, and `apps/web/src/components/ui/theme-toggle.tsx`

## Phase 3: User Story 1 - Only Real, Useful UI (P1)

- [x] T008 [US1] Remove unused keys and rewrite Arabic and English copy in `apps/web/src/lib/i18n/messages.ts`
- [x] T009 [US1] Rebuild the brand panel and remove the carousel in `apps/web/src/features/auth/auth-card-layout.tsx`
- [x] T010 [P] [US1] Simplify `apps/web/src/features/auth/login-page.tsx` and `apps/web/src/features/team/accept-invitation-page.tsx`
- [x] T011 [US1] Remove the URL field and filler from `apps/web/src/features/workspace/create-workspace-page.tsx`
- [x] T012 [US1] Rebuild the shell and overview in `apps/web/src/features/workspace/workspace-shell-page.tsx`
- [x] T013 [US1] Delete the unused `apps/web/src/components/ui/secret-input.tsx`

## Phase 4: User Story 2 - An Interface That Responds (P1)

- [x] T014 [US2] Add haptics and motion to `apps/web/src/features/workspace/workspace-switcher.tsx`
- [x] T015 [US2] Add success and error haptics to team and workspace actions in `apps/web/src/features/team/team-page.tsx` and `apps/web/src/features/workspace/create-workspace-page.tsx`

## Phase 5: User Story 3 - Living Brand Mark and One Icon Language (P2)

- [x] T016 [US3] Add idle and assemble modes in `apps/web/src/components/brand/repix-logo.tsx` and use assemble in `apps/web/src/app/router.tsx`
- [x] T017 [US3] Migrate all icons to the icon module and remove `lucide-react` from `apps/web/package.json`

## Phase 6: User Story 4 - Safer, Clearer Controls (P2)

- [x] T018 [P] [US4] Write tests, then implement `apps/web/src/components/ui/listbox.test.tsx` and `apps/web/src/components/ui/listbox.tsx`
- [x] T019 [P] [US4] Write tests, then implement `apps/web/src/components/ui/confirm-dialog.test.tsx` and `apps/web/src/components/ui/confirm-dialog.tsx`
- [x] T020 [US4] Replace native selects and delete `apps/web/src/components/ui/select.tsx`
- [x] T021 [US4] Rebuild the team page with skeleton loading, confirmation, and a filtered empty state in `apps/web/src/features/team/team-page.tsx`

## Phase 7: Polish & Verification

- [x] T022 Update workflow tests in `apps/web/src/features/team/team-page.test.tsx`, `apps/web/src/features/workspace/create-workspace-page.test.tsx`, and `apps/web/src/features/auth/login-page.test.tsx`
- [x] T023 Record the icon, motion, and haptics rules in `apps/web/AGENTS.md`, `docs/brand/design-tokens.md`, and `docs/product/decisions.md`
- [x] T024 Render every screen in Arabic and English, light and dark, at 320px and desktop; run accessibility and reduced-motion checks
- [x] T025 Run format, lint, typecheck, unit tests, and build

## Dependencies

Phase 1 → Phase 2 → Phases 3–6 → Phase 7. T021 depends on T018 and T019.

## Phase 8: Adaptive Navigation & Logo Clarity (added 2026-11-01)

- [x] T026 [US2] Replace the mobile navigation with a hamburger drawer that mirrors in RTL and closes on Escape, backdrop, navigation, or widening the window, in `apps/web/src/components/ui/drawer.tsx`, `apps/web/src/components/ui/drawer.test.tsx`, and `apps/web/src/features/workspace/workspace-shell-page.tsx`
- [x] T027 [US3] Fix the soft logo on 1x screens by enlarging it, using geometric precision, and not holding a transform after the entrance in `apps/web/src/styles/globals.css`
- [x] T028 [US3] Invert the logo tokens in dark mode in `apps/web/src/styles/globals.css`
- [x] T029 [US4] Raise destructive button text to AA contrast in `apps/web/src/styles/globals.css`
