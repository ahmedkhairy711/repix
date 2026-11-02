# Tasks: Business Knowledge Base

**Input**: [plan.md](./plan.md), [spec.md](./spec.md), [data-model.md](./data-model.md), [contracts/http-api.md](./contracts/http-api.md), [research.md](./research.md)

**Format**: `- [ ] T### [P] [Story] Description` — `[P]` can run in parallel (different files, no unfinished dependency).

## Phase 1: Setup

- [x] T001 Move `working-hours.policy.ts` and its spec from `apps/api/src/modules/businesses/` to `apps/api/src/common/policies/` and update imports; existing tests stay green
- [x] T002 [P] Move `WorkingHoursCard` from `apps/web/src/features/business/working-hours-card.tsx` to `apps/web/src/components/working-hours-card.tsx` (second use) and update imports

## Phase 2: Foundational (blocks all stories)

- [x] T003 Add `packages/contracts/src/knowledge.ts`: entry type and state enums, policy and price kinds, per-type content shapes, `KnowledgeEntryDto`, list, create, edit, action, and preview inputs and DTOs, field limits, `KNOWLEDGE_ENTRY_LIMIT` and `KNOWLEDGE_BRANCH_LIMIT`; export from `index.ts`
- [x] T004 Add knowledge error codes (`KNOWLEDGE_ENTRY_NOT_FOUND`, `KNOWLEDGE_VERSION_CONFLICT`, `KNOWLEDGE_INVALID_TRANSITION`, `KNOWLEDGE_ENTRY_ARCHIVED`, `KNOWLEDGE_LIMIT_REACHED`, `KNOWLEDGE_BRANCH_INVALID`) to `packages/contracts/src/auth.ts`
- [x] T005 Add enums and the `KnowledgeEntry` model to `apps/api/prisma/schema.prisma` and a migration with the check constraints and indexes from data-model.md
- [x] T006 [P] Write failing unit tests, then implement `apps/api/src/modules/knowledge/text-normalizer.ts`: diacritics, tatweel, letter variants, Arabic-Indic digits, prefix stripping, stop words, tokenising (covers FR-020 and the US4-3 examples)
- [x] T007 [P] Write failing unit tests, then implement `apps/api/src/modules/knowledge/knowledge-content.policy.ts`: per-type validation with field error codes, trimming, price rules, closure date rules, branch hours through the shared policy, and `searchTextFor(type, content)`
- [x] T008 [P] Write failing unit tests, then implement `apps/api/src/modules/knowledge/closure-status.ts` (upcoming, active, past in the workspace timezone)
- [x] T009 Add `knowledge_entry.approved`, `.archived`, `.restored` to `AuditAction` in `apps/api/src/modules/audit/audit.service.ts`
- [x] T010 Create `apps/api/src/modules/knowledge/knowledge.module.ts`, register it in the app module, and add `knowledge-api.ts` in `apps/web/src/features/knowledge/`

## Phase 3: User Story 1 — Services and prices, approval lifecycle (P1) 🎯 MVP

**Goal**: Owners and Admins create, edit, and approve services; Agents read approved ones.
**Independent test**: Draft absent from list for Agent and from search; approved present; pending edit keeps the old price; stale version refused; other workspace gets 404.

- [x] T011 [US1] Write e2e tests in `apps/api/test/knowledge.e2e-spec.ts` for create (draft and save-and-approve), edit draft, edit approved → pending, approve pending, discard, stale version, Agent read-only and 403 on writes, Agent 404 on drafts, cross-workspace 404 on every route, validation errors, and audit rows
- [x] T012 [US1] Implement `knowledge.service.ts`: create, get, list (role-aware filters, `q`, counts), edit, approve, discard-changes, with compare-and-set versioning, `search_text` upkeep, limit checks, and audit in the same transaction
- [x] T013 [US1] Implement `dto/knowledge.dto.ts` and `knowledge.controller.ts` with guards, roles, CSRF, and OpenAPI annotations per contracts/http-api.md
- [x] T014 [US1] Use `KnowledgeService.hasApprovedEntry` in `apps/api/src/modules/businesses/businesses.service.ts` for the Knowledge onboarding step and update `apps/api/test/business-profile.e2e-spec.ts`
- [x] T015 [P] [US1] Write failing tests, then implement `apps/web/src/features/knowledge/price.ts` (pounds ↔ piastres, Arabic and English formatting, "Price on request")
- [x] T016 [US1] Build `knowledge-page.tsx`: type tabs with `SegmentedTabs`, state filter, search box, list rows with state badges in words, price, author and approval lines, pending-changes marker, loading, empty, error, and read-only states; add `/app/knowledge` route and nav item
- [x] T017 [US1] Build `entry-editor-drawer.tsx` with `service-fields.tsx`: Save draft, Save and approve, Approve, Discard changes, conflict message with reload, field errors mapped from codes
- [x] T018 [US1] Add Arabic and English copy to `apps/web/src/lib/i18n/messages.ts`; make the onboarding Knowledge step link to `/app/knowledge`
- [x] T019 [US1] Write `knowledge-page.test.tsx` and `entry-editor-drawer.test.tsx`: states, Agent view without actions, save-and-approve, pending marker, conflict, and entry text containing markup rendered as plain text (FR-016)

## Phase 4: User Story 2 — FAQs, policies, archive and restore (P1)

**Goal**: FAQs and policies share the lifecycle; archived entries leave use and can be restored.
**Independent test**: FAQ and policy found after approval; archived entry gone from list and search; restore returns a Draft; restore past the limit refused.

- [x] T020 [US2] Extend the e2e suite: FAQ and policy validation, archive, restore with pending content, edit on archived (409), invalid transitions, limit reached on create and restore
- [x] T021 [US2] Implement archive and restore in `knowledge.service.ts` and the controller
- [x] T022 [P] [US2] Add `faq-fields.tsx` and `policy-fields.tsx`, archive with `ConfirmDialog`, an Archived filter with restore, and their tests

## Phase 5: User Story 3 — Branches and closures (P2)

**Goal**: Extra branches with hours, and closed days for the business or one branch.
**Independent test**: Branch without hours shows "Same hours as main location"; closure status computed; archived branch's closures excluded; branch limit enforced.

- [x] T023 [US3] Extend the e2e suite: branch hours validation, branch limit, closure dates, closure branch from another workspace or archived (422), closure status, archived branch hides its closures
- [x] T024 [US3] Handle branch and closure columns (`starts_on`, `ends_on`, `branch_entry_id`) and branch checks in `knowledge.service.ts`
- [x] T025 [P] [US3] Add `branch-fields.tsx` (reusing `WorkingHoursCard` with a "same as main" option) and `closure-fields.tsx` (date range, whole business or branch picker with `Listbox`), with Upcoming, Active, and Past labels and tests

## Phase 6: User Story 4 — Match preview (P2)

**Goal**: Any member tests a question and sees what approved knowledge would be found.
**Independent test**: Spelling variants match; drafts, pending, archived, and past never appear; no-match message; closures always included.

- [x] T026 [US4] Extend the e2e suite: preview ranking, variant spellings, exclusion of draft, pending, archived, past, and other-workspace entries, blank or punctuation-only question (400), Agent access
- [x] T027 [US4] Implement `knowledge-search.service.ts` (normalised OR prefix query, `ts_rank_cd`, top 5, matched terms, always-included closures) and the preview route
- [x] T028 [US4] Add a 20-question Arabic and English fixture with expected entries and a test asserting at least 90% hit rate in the top 5 (SC-003); add a 1,000-entry timing check (SC-004)
- [x] T029 [P] [US4] Write failing tests, then implement `highlight.ts`
- [x] T030 [US4] Build `question-preview.tsx`: question box, results with highlights, Always included section with the business profile card and closures, no-match message, loading and error states, and tests

## Phase 7: Polish

- [x] T031 [P] Keyboard, focus, RTL, and contrast pass on the Knowledge screens with the design gates
- [x] T032 [P] Update `docs/product/decisions.md` (matching approach) and `apps/api/src/modules/README.md` (module name `knowledge/`, spec `013`)
- [x] T033 Run the quickstart walkthrough and `pnpm check`

## Dependencies

- Phase 1 → Phase 2 → US1. US2, US3, and US4 depend on US1's service and page, and are independent of each other.
- T006 and T007 block T012; T012 blocks T021, T024, and T027.
- US4's always-included closures need US3; without it, the preview simply shows none.

## Parallel examples

- Phase 2: T006, T007, T008 together, then T009 and T010.
- US1: T015 alongside T012 and T013.
- After US1: US2 (T020–T022), US3 (T023–T025), and US4 (T026–T030) can proceed side by side.

## Implementation strategy

Deliver US1 first: approved services with prices are enough to unlock F11 work. Add US2 next so FAQs and policies exist before AI testing, then US3 and US4. Commit per phase with Conventional Commits (`feat(contracts)`, `feat(api)`, `feat(web)`).
