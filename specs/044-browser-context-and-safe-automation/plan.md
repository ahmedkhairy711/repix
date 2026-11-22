# Implementation Plan: Zero-Code Browser Page Context & Safe UI Automation (Phase 1 MVP)

**Branch**: `feat/044-browser-context-and-safe-automation` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

## Summary

Deliver **Phase 1 MVP (Live Sanitized Page Context Reader + Safe AI Smart Form Auto-Fill)** across `@repix/contracts`, `@repix/embed-sdk`, `@repix/api`, `@repix/web`, and `@repix/chrome-extension` with zero database schema changes and zero new runtime dependencies. Because the Chrome Extension injects `@repix/embed-sdk` (`copilot-widget.v1.js`) into any tenant-configured web app, implementing the sanitized DOM bridge inside `@repix/embed-sdk` immediately unlocks zero-code page reading and safe form auto-fill for both Chrome Extension users and 1-line script embeds.

## Technical Context

- **Languages / Runtime**: TypeScript strict mode (Node 24, React 19 + Vite 8, NestJS modular monolith, Chrome MV3)
- **Workspace Packages Touched**:
  - `packages/contracts` (`@repix/contracts`) — pure TypeScript DTOs & `postMessage` / SSE union types
  - `packages/embed-sdk` (`@repix/embed-sdk`) — host-page DOM snapshot reader + safe SPA-compatible form filler + `loader.ts` RPC wiring
  - `apps/api` (`@repix/api`) — built-in `repix_propose_form_fill` planner tool, untrusted page snapshot prompt framing, strict allowlist validation against snapshot fields
  - `apps/web` (`@repix/web`) — `useHostBridge` RPC methods, opt-in "Read current page" toggle in `CopilotEmbedPage`, editable `FormFillCard` inside `ChatMessageBubble`, refreshed `public/copilot-widget.v1.js`
  - `packages/chrome-extension` (`@repix/chrome-extension`) — repackaged zip (`apps/web/public/downloads/repix-chrome-extension.zip`) if manifest/popup copy notes the new capability
- **Database Migrations**: None required for Phase 1 (ephemeral per-turn page snapshot + client-side fill). Phase 2 UI Playbooks will introduce a tenant-scoped `UiPlaybook` table in its own spec/migration.
- **Testing**: Vitest unit & component tests across `@repix/embed-sdk`, `@repix/api`, and `@repix/web`.

## Constitution Check

| Principle                                             | Compliance                                                                                                                                                                                                                                          |
| :---------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **I. Tenant Isolation**                               | Copilot runs continue verifying `publicKey` + tenant ownership + host origin (`allowedDomains`) on every request.                                                                                                                                   |
| **II. Security & Privacy by Default**                 | Sensitive inputs (`password`, `hidden`, `file`, `otp`, `cvv`, `card`, `token`, `secret`, `ssn`, `pin`) are strictly excluded from reading AND writing; page text is bounded (3,000 chars) and framed as UNTRUSTED DATA to prevent prompt injection. |
| **III. Official Channels / No Prohibited Automation** | Strictly operates on tenant-approved business domains only; never automates personal WhatsApp/WhatsApp Web or bypasses CAPTCHAs/anti-bot gates.                                                                                                     |
| **V. Grounded AI & Fail Safely**                      | `repix_propose_form_fill` validates every proposed `fieldKey` against the snapshot's actual non-sensitive field list; invalid keys are discarded.                                                                                                   |
| **VI. Human Control Always Overrides Automation**     | Form fill NEVER clicks buttons or submits forms; user previews and can edit every value before clicking "Fill Form Now", then manually inspects highlighted inputs and clicks Save/Submit.                                                          |
| **VII. Modular Monolith / YAGNI**                     | Zero new services, databases, or third-party dependencies. Clean modular helpers under the 420-line limit.                                                                                                                                          |
| **IX. RTL & Localization**                            | All widget UI strings, toggle labels, privacy notices, and card actions support Arabic (RTL) and English (LTR).                                                                                                                                     |

## Architecture & Data Flow (Phase 1)

```text
[Host Web App DOM (no source code needed)]
        │  1. User toggles "Read current page" ON & submits prompt in Copilot Widget
        │  2. Widget -> postMessage(REPIX_PAGE_SNAPSHOT_REQUEST) -> Embed Loader
        │  3. Embed Loader runs captureSanitizedPageSnapshot(document)
        │     (skips password/hidden/secret fields & Repix widget root; caps text/fields)
        │  4. Embed Loader -> postMessage(REPIX_PAGE_SNAPSHOT_RESPONSE) -> Widget
        │  5. Widget sends StartCopilotRunInput { prompt, pageContext: { ..., pageSnapshot } } -> Repix API
        │  6. Repix API injects [UNTRUSTED PAGE SNAPSHOT DATA] + exposes `repix_propose_form_fill`
        │     (ONLY when snapshot has fillable fields)
        │  7. LLM either answers/summarizes OR calls `repix_propose_form_fill`
        │  8. API validates every fieldKey against snapshot allowlist -> emits SSE `run.form_fill_proposed`
        │  9. Widget renders editable FormFillCard ("تعبئة النموذج الآن")
        │ 10. User reviews/edits & clicks "Fill Form Now" -> postMessage(REPIX_FORM_FILL_REQUEST)
        │ 11. Embed Loader fills visible non-sensitive inputs (React/Vue/Angular compatible),
        │     highlights filled inputs briefly, NEVER clicks submit -> returns REPIX_FORM_FILL_RESULT
```

## File-Level Plan

1. `packages/contracts/src/copilot.ts`: Add `CopilotPageFieldDto`, `CopilotPageSnapshotDto`, `CopilotFormFillItemDto`, `CopilotFormFillProposalDto`, extend `CopilotPageContextDto`, `CopilotSseEvent`, `HostToWidgetMessage`, `WidgetToHostMessage`.
2. `packages/embed-sdk/src/page-dom-bridge.ts` (+ `page-dom-bridge.test.ts`): Pure DOM snapshot capture + sensitive-field filter + SPA-safe form filler + visual highlight.
3. `packages/embed-sdk/src/loader.ts` (+ `loader.test.ts`): Handle `REPIX_PAGE_SNAPSHOT_REQUEST` and `REPIX_FORM_FILL_REQUEST` messages safely from `expectedOrigin`.
4. `apps/api/src/modules/copilot/copilot-prompt-helpers.ts` (+ `copilot-prompt-helpers.spec.ts`): Add `BUILTIN_FORM_FILL_TOOL_SLUG`, `BUILTIN_FORM_FILL_TOOL_DEF`, `parseFormFillItems`, and bounded untrusted snapshot context formatting.
5. `apps/api/src/modules/copilot/copilot-planner-steps.ts` & `copilot-orchestrator.service.ts` (+ `copilot-orchestrator.service.spec.ts`): Conditionally expose `repix_propose_form_fill` when `pageSnapshot.fields` exist; handle `handleFormFillToolStep` and emit `run.form_fill_proposed`.
6. `apps/web/src/features/copilot-embed/`:
   - `copilot-embed-types.ts`: Add `formFill` + `formFillResult` to `ChatMessage`, Arabic/English copy, contextual starters for page reading/form fill.
   - `use-host-bridge.ts`: Add `requestPageSnapshot()` and `requestFormFill(fields)`.
   - `use-copilot-chat.ts`: Request live snapshot before sending when `readPageEnabled` is on; handle `run.form_fill_proposed` SSE event; add `applyFormFill(messageId, fields)` handler.
   - `form-fill-card.tsx`: Clean presentational card with editable values, safety notice, 1-click Fill button, and status feedback.
   - `chat-message-bubble.tsx` & `copilot-embed-page.tsx`: Render `FormFillCard` and add the opt-in **"Read current page"** toggle pill above the composer.
   - `copilot-embed-page.test.tsx`: Add end-to-end widget component test covering page snapshot request -> `run.form_fill_proposed` -> editable preview -> 1-click safe fill RPC.
7. Build `@repix/embed-sdk` bundle into `apps/web/public/copilot-widget.v1.js` and verify the full workspace CI gate (`format`, `lint`, `typecheck`, `test`, `build`).
