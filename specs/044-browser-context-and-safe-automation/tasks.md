# Tasks: Zero-Code Browser Page Context & Safe UI Automation

**Input**: Design documents from `/specs/044-browser-context-and-safe-automation/`  
**Prerequisites**: [spec.md](./spec.md), [plan.md](./plan.md)

## Phase 1 — Shared Contracts (Foundational)

- [x] **T001** [P1] Extend `packages/contracts/src/copilot.ts` with `CopilotPageFieldDto`, `CopilotPageSnapshotDto`, `CopilotFormFillItemDto`, `CopilotFormFillProposalDto`, optional `pageSnapshot` on `CopilotPageContextDto`, `run.form_fill_proposed` SSE event, and `REPIX_PAGE_SNAPSHOT_*` / `REPIX_FORM_FILL_*` postMessage types; rebuild `@repix/contracts`.

## Phase 2 — User Story 1 & 2: Host-Page DOM Sanitizer & Safe Form Filler (`@repix/embed-sdk`)

- [x] **T002** [US1][US2] Create `packages/embed-sdk/src/page-dom-bridge.ts` implementing:
  - `isSensitiveField()` (excludes `password`, `hidden`, `file`, OTP, card, token, secret, PIN, Arabic equivalents)
  - `captureSanitizedPageSnapshot(doc)` (excludes Repix widget root, caps text at 3,000 chars / 15 headings / 40 visible fields, extracts `<select>` options)
  - `applySafeFormFill(doc, items)` (SPA-compatible native value setter + `input`/`change` events, `<select>` value/label matching, brief visual highlight, zero auto-submit)
- [x] **T003** [P] [US1][US2] Write comprehensive unit & security tests in `packages/embed-sdk/src/page-dom-bridge.test.ts` verifying sensitive-field exclusion, widget self-exclusion, truncation bounds, select matching, SPA event dispatch, and zero submit triggering.
- [x] **T004** [US1][US2] Wire `REPIX_PAGE_SNAPSHOT_REQUEST` and `REPIX_FORM_FILL_REQUEST` in `packages/embed-sdk/src/loader.ts` (strictly checking `event.origin === expectedOrigin`) and extend `packages/embed-sdk/src/loader.test.ts`.

## Phase 3 — User Story 1 & 2: Grounded Copilot API Planner Support (`@repix/api`)

- [x] **T005** [US1][US2] Update `apps/api/src/modules/copilot/copilot-prompt-helpers.ts` with `BUILTIN_FORM_FILL_TOOL_SLUG`, `BUILTIN_FORM_FILL_TOOL_DEF`, `parseFormFillItems()` allowlist validator, and bounded `[UNTRUSTED PAGE SNAPSHOT DATA]` prompt framing.
- [x] **T006** [US1][US2] Update `apps/api/src/modules/copilot/copilot-planner-steps.ts` and `apps/api/src/modules/copilot/copilot-orchestrator.service.ts` to conditionally expose `repix_propose_form_fill` when fillable fields exist and emit `run.form_fill_proposed` via `handleFormFillToolStep()`.
- [x] **T007** [P] [US1][US2] Add unit tests in `apps/api/src/modules/copilot/copilot-prompt-helpers.spec.ts` and `apps/api/src/modules/copilot/copilot-orchestrator.service.spec.ts` covering snapshot prompt framing, conditional tool exposure, and rejection of non-allowlisted / sensitive field keys.

## Phase 4 — User Story 1 & 2: Embedded Copilot Widget UI (`@repix/web`)

- [x] **T008** [US1][US2] Update `apps/web/src/features/copilot-embed/copilot-embed-types.ts` with `formFill` / `formFillResult` message state, Arabic/English copy, and page-aware starter prompts.
- [x] **T009** [US1][US2] Update `apps/web/src/features/copilot-embed/use-host-bridge.ts` with `requestPageSnapshot()` and `requestFormFill(fields)` postMessage RPC helpers (with safe timeouts).
- [x] **T010** [US2] Create `apps/web/src/features/copilot-embed/form-fill-card.tsx` rendering an editable preview card with clear safety notice ("تعبئة الحقول فقط — أنت من يراجع ويضغط حفظ"), 1-click Fill CTA, and filled/skipped result badge.
- [x] **T011** [US1][US2] Wire `readPageEnabled` opt-in toggle, live snapshot capture before sending, `run.form_fill_proposed` SSE handling, and `applyFormFill()` into `use-copilot-chat.ts`, `chat-message-bubble.tsx`, and `copilot-embed-page.tsx`.
- [x] **T012** [P] [US1][US2] Add component tests in `apps/web/src/features/copilot-embed/copilot-embed-page.test.tsx` verifying the opt-in toggle, live page snapshot RPC, FormFillCard rendering/editing, and 1-click safe fill RPC.

## Phase 5 — Build Artifacts, Verification & Ship

- [x] **T013** Rebuild `@repix/embed-sdk` bundle (`apps/web/public/copilot-widget.v1.js`) so both 1-line script embeds and Chrome Extension load the updated DOM bridge.
- [x] **T014** Run full workspace verification (`pnpm format && pnpm lint && pnpm typecheck && pnpm test && pnpm build`) and confirm zero errors/warnings.

## Backlog — Phase 2 & 3 (Future Dedicated Specs/PRs)

- [ ] **T015** [US3 · Phase 2] Teach-by-Demonstration UI Playbook Recorder & Semantic Locator engine in `@repix/chrome-extension` + `UiPlaybook` persistence & Policy Engine integration in `@repix/api`.
- [ ] **T016** [US3 · Phase 2] Visual step-by-step Playbook Runner with live Stop button, mandatory pre-submit confirmation highlight, and Action Studio Playbooks tab.
- [ ] **T017** [US4 · Phase 3] Hybrid API-First + UI Fallback planner routing and automated UI drift alerts.
