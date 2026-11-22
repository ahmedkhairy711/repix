# Tasks: 041 — Smart Action Discovery & Visual Studio

- [x] **T001 [Contracts]** Add Action Discovery preview, AI enrich, and Safe Merge commit DTOs to `packages/contracts/src/actions.ts`.
- [x] **T002 [API Parsers]** Implement pure `action-noise-filter.ts`, `curl-importer.ts`, `har-importer.ts`, and `swagger-url-fetcher.ts` with comprehensive unit tests.
- [x] **T003 [API Service & Routes]** Implement `action-discovery.service.ts`, `dto/action-discovery.dto.ts`, wire endpoints on `ActionCatalogController` + `ActionCatalogModule`, and add unit tests (`action-discovery.service.spec.ts`).
- [x] **T004 [Web Helpers & Visual Editors]** Create `action-schema-helpers.ts` (+ tests), `visual-params-editor.tsx`, `action-import-preview-table.tsx`, and `smart-action-importer.tsx`.
- [x] **T005 [Web Integration]** Wire Smart Discovery Importer, Visual Input Builder, Dry-Run Allowlist Picker, and Delete `ConfirmDialog` into `create-action-cards.tsx`, `action-settings-editor.tsx`, `action-dry-run-panel.tsx`, `actions-catalog-tab.tsx`, and `action-studio-api.ts`, and update tests.
- [x] **T006 [Verify & Ship]** Run full workspace CI gate (`contracts build`, `format`, `lint`, `typecheck`, `test`, `test:e2e`, `build`), open PR, verify CI, and merge to `main`.
