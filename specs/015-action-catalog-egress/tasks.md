# Tasks: Action Catalog, OpenAPI Importer & Safe Egress (`015-action-catalog-egress`)

## Phase 1: Setup & Contracts

- [x] T001 Install `yaml` and `jose` in `apps/api/package.json`
- [x] T002 Create `packages/contracts/src/actions.ts` with enums, limits, mapping types, and DTOs; add error codes to `packages/contracts/src/auth.ts`; export from `packages/contracts/src/index.ts`
- [x] T003 Add 5 enums + `ExternalSystem` + `ActionDefinition` models to `apps/api/prisma/schema.prisma`, write migration `20261120150000_add_action_catalog/migration.sql`, run `prisma:generate`, and add audit actions in `apps/api/src/modules/audit/audit.service.ts`

## Phase 2: Security & Transport Primitives (`action-executor`)

- [x] T004 [P] [US3] Implement `ssrf-guard.ts` and `ssrf-guard.spec.ts` (IPv4/IPv6 CIDR blocking, IPv4-mapped IPv6, hostname blocklist, `allowedDomains`, HTTPS enforcement in prod)
- [x] T005 [P] [US3] Implement `hmac-signer.ts` and `hmac-signer.spec.ts` (canonical signing, constant-time `verifyRepixSignature`, ±300s anti-replay)
- [x] T006 [P] [US3] Implement `output-redactor.ts` and `output-redactor.spec.ts` (`responseRootPath`, fail-closed `outputAllowlist`, Laravel/RFC 7807 `errorMessagePath`)
- [x] T007 [US3] Implement `execution-transport.port.ts`, `safe-http.transport.ts` (+ `.spec.ts`), `browser-proxy.transport.ts` (+ `.spec.ts`), and `action-executor.module.ts`

## Phase 3: Action Catalog & OpenAPI 3.x Importer (`action-catalog`)

- [x] T008 [P] [US2] Implement `openapi-importer.ts` and `openapi-importer.spec.ts` (JSON/YAML OpenAPI 3.0/3.1 parser, cycle-safe local `$ref` resolution, disabled-by-default safe risk tiers)
- [x] T009 [US1] Implement `external-systems.service.ts` (CRUD, SSRF URL validation, `SecretBox` encryption, one-time secret generation/rotation, handshake ping, audit)
- [x] T010 [US2] Implement `action-definitions.service.ts` (manual CRUD, OpenAPI transactional import, slug uniqueness, limits, optimistic versioning, Agent enabled-only filter, audit)
- [x] T011 [US1] [US2] Implement `dto/action-catalog.dto.ts`, `action-catalog.controller.ts`, `action-catalog.module.ts`, and register modules in `apps/api/src/app.module.ts`

## Phase 4: Verification & Polish

- [x] T012 [US1] [US2] [US3] Write Supertest e2e suite `apps/api/test/action-catalog.e2e-spec.ts` covering all 3 execution modes, secret encryption/masking, OpenAPI import disabled-by-default, SSRF rejections, Agent RBAC, and cross-workspace isolation
- [x] T013 Update `apps/api/src/modules/README.md` and run `pnpm format && pnpm format:check && pnpm typecheck && pnpm lint && pnpm test && pnpm build`
