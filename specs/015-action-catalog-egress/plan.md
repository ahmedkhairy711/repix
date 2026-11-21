# Implementation Plan: Action Catalog, OpenAPI Importer & Safe Egress (`015-action-catalog-egress`)

**Branch**: `015-action-catalog-egress` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

## Summary

Add two cleanly separated NestJS modules inside `@repix/api`:

1. `action-executor/`: `ExecutionTransport` abstraction (`SafeHttpTransport` for Level 2/3 and `BrowserProxyTransport` for Level 1), `SsrfGuard` (DNS + IP range + redirect + domain allowlist protection), `HmacSigner` (`Act-As` canonical signing + constant-time verification), and `OutputRedactor` (fail-closed allowlist projection + error extraction).
2. `action-catalog/`: `ExternalSystem` and `ActionDefinition` Prisma models and services with `SecretBox` encryption, OpenAPI 3.0/3.1 JSON/YAML importer (all actions disabled by default), handshake ping endpoint, optimistic versioning, audit logging, and full REST controller.

## Constitution Check

- **I. Tenant Isolation**: **PASS**. Every `external_systems` and `action_definitions` row carries `tenant_id`; cross-workspace negative tests cover all endpoints.
- **II. Security & Privacy**: **PASS**. Secrets encrypted via `SecretBox` with AAD `tenant:<tenantId>:external-system:<systemId>`; SSRF guard blocks internal networks & redirects; Level 2 user tokens stay ephemeral in memory (never stored/logged); `OutputRedactor` fails closed on empty allowlists.
- **III. Provider Abstraction**: **PASS**. All outbound transports sit behind `ExecutionTransportPort` (`BrowserProxyTransport`, `SafeHttpTransport`, future `PrivateTunnelTransport`).
- **VII. Modular Monolith**: **PASS**. Encapsulated `action-catalog/` and `action-executor/` modules inside `@repix/api`. Only `yaml` and `jose` lightweight packages added.
- **VIII. Tests**: **PASS**. Full unit suites for every security primitive + Supertest e2e suite.

## Project Structure

```text
packages/contracts/src/actions.ts
apps/api/prisma/migrations/20261120150000_add_action_catalog/migration.sql
apps/api/src/modules/action-executor/
├── action-executor.module.ts
├── execution-transport.port.ts
├── ssrf-guard.ts (+ .spec.ts)
├── hmac-signer.ts (+ .spec.ts)
├── output-redactor.ts (+ .spec.ts)
├── safe-http.transport.ts (+ .spec.ts)
└── browser-proxy.transport.ts (+ .spec.ts)
apps/api/src/modules/action-catalog/
├── action-catalog.module.ts
├── openapi-importer.ts (+ .spec.ts)
├── external-systems.service.ts
├── action-definitions.service.ts
├── action-catalog.controller.ts
└── dto/action-catalog.dto.ts
apps/api/test/action-catalog.e2e-spec.ts
```
