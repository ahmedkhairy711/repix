# Implementation Plan: 042 — Chrome Extension Action Recorder & 4-Step Onboarding

## Module Breakdown

1. **`packages/chrome-extension/`**:
   - `src/recorder.ts` + `src/recorder.test.ts`: Pure request sanitizer (strips headers/cookies/concrete PII values), route deduplicator, and HAR 1.2 exporter compatible with `Spec 041` `har-importer.ts`.
   - `src/recorder-page-hook.ts` + `vite.recorder.config.ts`: Lightweight IIFE page-world `fetch`/`XHR` hook that posts sanitized structural captures via `window.postMessage` only while recording is active.
   - `src/chrome-api.ts`: Add typed `storage.local` + `tabs` messaging helpers.
   - `src/content.ts`: Listen for popup `REPIX_RECORDER_START` / `REPIX_RECORDER_STOP` messages, inject `recorder-hook.js` on demand, persist deduplicated sanitized captures in `chrome.storage.local`.
   - `public/manifest.json`, `public/popup.html`, `src/popup.ts`, `package.json`: Add Action Recorder panel in popup with Start/Stop, live list, Copy HAR, Download HAR + Open Repix Studio, and Clear.
2. **`apps/web/src/features/workspace/` & i18n**:
   - Upgrade `quick-start-journey-card.tsx` to 4 live steps (`approvedKnowledgeCount`, `connectedSystemsCount`, `enabledActionsCount`, `executionsWindow`) with `ProgressBar`, automatic next-step highlight, and bilingual copy in `apps/web/src/lib/i18n/domains/`.
   - Pass `enabledActionsCount` and `executionsWindow` from `workspace-analytics-grid.tsx`.
   - Update `quick-start-journey-card.test.tsx` and `workspace-analytics-grid.test.tsx`.
