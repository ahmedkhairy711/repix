# Feature Specification: Smart Action Discovery & Visual Parameter/Allowlist Studio

**Feature Branch**: `feat/041-smart-action-discovery`
**Created**: 2026-11-22
**Status**: Active
**Related Specs**: `015-action-catalog-egress`, `020-copilot-enterprise-suite`, `040-ai-model-tiers-and-fallback`

## Problem Statement

1. **High friction extracting CRM actions**: Business teams and developers currently have to hand-write action forms (which save an empty `inputSchemaJson: { type: "object", properties: {} }`) or paste raw OpenAPI text with zero preview, filtering, or file upload.
2. **Missing practical developer inputs**: Most internal B2B CRMs lack polished OpenAPI specs — developers rely on Chrome DevTools `Copy as cURL`, `Save all as HAR`, Postman collections, or live Swagger URLs (often behind temporary Bearer tokens).
3. **Manual privacy & schema editing**: Admins must manually type comma-separated `outputAllowlist` field names and cannot edit input parameters visually.
4. **Unsafe re-imports**: Re-importing a spec after a CRM adds endpoints should refresh schemas without wiping custom Arabic/English labels, `outputAllowlist`, RBAC roles, policies, or enabled status.

## Functional Requirements

- **FR-1 (4-Way Action Discovery Preview)**:
  - `POST /api/v1/workspaces/:workspaceId/external-systems/:systemId/actions/discovery/preview` supports:
    - `curl`: Parses shell-quoted `cURL` commands (`-X`, URL, query params, JSON body), auto-parameterizes numeric/UUID path segments, strips all auth/cookie/CSRF headers, and generates a draft action.
    - `swagger_url`: SSRF-safe server-side fetch (reusing `validateTargetUrlAndResolveDns` with `ALLOW_LOCAL_DEV_EGRESS` support in dev only), auto-probing `/openapi.json`, `/swagger.json`, `/api-docs-json`, `/docs-json`, `/v3/api-docs`, with an optional ephemeral `authHeader` that is NEVER persisted or logged.
    - `spec_text`: OpenAPI 3.x (JSON/YAML) or Postman Collection v2.x JSON.
    - `har`: Chrome DevTools HAR 1.2 JSON (filters static assets & `OPTIONS`, deduplicates by `(method, normalizedPath)`, strips auth/cookie headers).
  - Returns preview drafts stamped with `operation: 'new' | 'update'`, `isNoisy` flags for `/auth/*`, `/login`, `/health`, `/metrics`, etc., and `sanitizedHeadersCount`.
- **FR-2 (Optional AI Auto-Enrich)**:
  - `POST /api/v1/workspaces/:workspaceId/external-systems/:systemId/actions/discovery/enrich` calls `AiExecutionService` (using the workspace's configured AI, including `$0` Groq) to generate clean Arabic `displayNameAr`, English `displayNameEn`, and clear `description` for selected preview drafts before saving.
- **FR-3 (Safe Merge Commit)**:
  - `POST /api/v1/workspaces/:workspaceId/external-systems/:systemId/actions/discovery/commit` transactionally commits selected drafts:
    - New slugs are created with `isEnabled: false` (Secure by Default).
    - Existing slugs update ONLY `httpMethod`, `pathTemplate`, `inputSchemaJson`, and `requestMappingJson`, strictly preserving custom labels, descriptions, `outputAllowlist`, `responseRootPath`, `requiredRoles`, `requiredPermissions`, `isEnabled`, and policy rules.
- **FR-4 (Visual Input Builder & Dry-Run Allowlist Picker)**:
  - Visual parameter editor (`name`, `type`, `location`, `required`, `description`) in both manual action creation and `ActionSettingsEditor`.
  - Interactive field checkbox extractor in `ActionDryRunPanel` that parses sample CRM JSON responses, auto-unchecks sensitive keys (`password`, `token`, `secret`, `hash`, `ssn`, `cost`, `profit`, `margin`, `salary`), and applies selected fields + detected `responseRootPath` to `outputAllowlist` in 1 click.
  - Confirmation dialog (`ConfirmDialog`) before deleting an action.

## Security & Non-Functional Requirements

- **Zero secret persistence**: Auth headers from `cURL`, `HAR`, and `swagger_url` are strictly stripped and never stored in PostgreSQL, returned to the client, or written to Pino logs.
- **SSRF protection**: All outbound Swagger URL probes enforce `validateTargetUrlAndResolveDns` and a strict 2 MB / 8 s limit.
- **Tenant isolation & RBAC**: All discovery endpoints require authenticated Owner/Admin workspace membership + CSRF header.
