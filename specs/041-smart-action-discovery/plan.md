# Implementation Plan: 041 — Smart Action Discovery & Visual Studio

## Module Breakdown

1. **`packages/contracts/src/actions.ts`**:
   - Add `ActionDiscoverySource`, `ActionDiscoveryOperation`, `DiscoveredActionDraftDto`, `PreviewActionDiscoveryInput/ResultDto`, `EnrichDiscoveredActionsInput/ResultDto`, `CommitDiscoveredActionsInput/ResultDto`.
2. **`apps/api/src/modules/action-catalog/`**:
   - `action-noise-filter.ts`: Pure endpoint noise classifier + sensitive header sanitizer + numeric/UUID path segment parameterizer.
   - `curl-importer.ts` + `curl-importer.spec.ts`: Pure shell-quoted cURL parser → `ParsedOpenApiAction` + `sanitizedHeadersCount`.
   - `har-importer.ts` + `har-importer.spec.ts`: Pure Chrome HAR 1.2 parser → deduplicated `ParsedOpenApiAction[]` + `sanitizedHeadersCount`.
   - `swagger-url-fetcher.ts` + `swagger-url-fetcher.spec.ts`: SSRF-safe fetcher with auto-probe fallback paths and ephemeral `authHeader`.
   - `action-discovery.service.ts` + `action-discovery.service.spec.ts`: Orchestrates `preview`, `enrichDrafts` (via `AiExecutionService`), and transactional Safe Merge `commit`.
   - `dto/action-discovery.dto.ts`: Class-validator DTOs for preview, enrich, and commit endpoints.
   - Wire into `action-catalog.controller.ts` and `action-catalog.module.ts` (importing `AiModule`).
3. **`apps/web/src/features/action-studio/`**:
   - `action-schema-helpers.ts` + `action-schema-helpers.test.ts`: Pure bidirectional converters for Visual Input Parameters + Dry-Run JSON field extractor with sensitive-field auto-exclusion.
   - `visual-params-editor.tsx`: Reusable visual parameter rows editor.
   - `action-import-preview-table.tsx`: Smart preview table with noise filter toggle, new/update badges, risk tier dropdown, AI Auto-Enrich trigger, and Safe Merge commit.
   - `smart-action-importer.tsx`: 3-tab Smart Discovery Importer (`cURL` / `Swagger URL` / `Upload OpenAPI·Postman·HAR`).
   - Update `create-action-cards.tsx`, `action-settings-editor.tsx` (add Visual Params Editor + `ConfirmDialog` for delete), `action-dry-run-panel.tsx` (add 1-click Allowlist Field Picker), `actions-catalog-tab.tsx`, and `action-studio-api.ts`.
   - Unit tests in `action-studio-page.test.tsx` + `action-schema-helpers.test.ts` + backend unit & E2E verification.
