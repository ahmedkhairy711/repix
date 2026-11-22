# Feature Specification: Chrome Extension Action Recorder & Interactive 4-Step Onboarding

**Feature Branch**: `feat/042-chrome-action-recorder-and-onboarding`
**Created**: 2026-11-22
**Status**: Active
**Related Specs**: `024-copilot-enterprise-deployment`, `033-ai-assistant-first-launch-mode`, `041-smart-action-discovery`

## Problem Statement

1. **Zero-code Action Extraction for Non-Technical Admins**: Even with `cURL`, `Swagger URL`, and `HAR` import in Action Studio (`Spec 041`), non-technical CRM/ERP managers still prefer clicking "Record" inside their browser while performing normal tasks rather than opening Chrome DevTools Network tab.
2. **Guided Activation on Overview**: The current 3-step `QuickStartJourneyCard` on `/app` Overview lacks a progress bar, never marks Step 2 complete, and does not track whether the user has actually enabled an Action or run their first Assistant query.

## Functional Requirements

- **FR-1 (Sanitized Chrome Extension Action Recorder)**:
  - Add an on-demand **Action Recorder** mode to `@repix/chrome-extension`:
    - Pure sanitizer & deduplicator (`recorder.ts`) that captures ONLY HTTP method, URL path/query keys, and JSON body schema keys (replacing all concrete values with safe typed placeholders so **zero PII** is stored or exported) and strictly omits `Authorization`, `Cookie`, and all request headers.
    - Ignores static assets (`.js`, `.css`, `.png`, `.svg`, fonts), `OPTIONS` preflights, and Repix's own origin.
    - Page-world `fetch` / `XMLHttpRequest` interceptor (`recorder-page-hook.ts`) injected ONLY when the user clicks "Start Recording" in the popup.
    - Popup UI controls: Start/Stop Recording, live counter + captured endpoint list, 1-click **Export HAR & Open Repix Action Studio**, **Copy HAR JSON**, and **Clear** — feeding directly into `Spec 041` Smart Action Discovery.
- **FR-2 (Live 4-Step Interactive Onboarding Checklist on Overview)**:
  - Upgrade `QuickStartJourneyCard` on `/app` Overview to a data-driven **4-step checklist** backed by `WorkspaceOverviewAnalyticsDto`:
    1. Approve Knowledge Base entries (`approvedKnowledgeCount > 0`)
    2. Connect an external CRM/ERP system (`connectedSystemsCount > 0`)
    3. Discover & enable at least one Action (`enabledActionsCount > 0`)
    4. Run your first AI Assistant query (`executionsWindow > 0`)
  - Show a live progress bar (`doneCount / 4` + percentage), automatically highlight the next incomplete step, and show a completion badge once all 4 steps are done.

## Security & Non-Functional Requirements

- **Zero PII / Zero Secrets in Extension Storage**: Captured requests never store headers, cookies, auth tokens, response bodies, or concrete JSON body values.
- **Minimal MV3 Permissions**: Only `storage` and `activeTab` — no `<all_urls>` network debugger permission required.
