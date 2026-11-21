# Feature Specification: Action Catalog, OpenAPI Importer & Safe Egress Transport

**Feature Branch**: `015-action-catalog-egress`

**Created**: 2026-11-20

**Status**: Draft

**Input**: "Build the multi-tenant External System registry supporting 3 progressive execution modes (`BROWSER_PROXY`, `USER_TOKEN_PASSTHROUGH`, `SERVER_ACT_AS`), the curated Action Catalog with Manual Builder and OpenAPI 3.x JSON/YAML Importer (all imported actions disabled by default), declarative request/response/error mapping, server-bound parameters, output allowlist redaction, and the Safe Egress Execution Transport with SSRF defense, HMAC `Act-As` signing, and idempotency keys."

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Register & Manage Connected External Systems Across 3 Progressive Modes (Priority: P1)

A workspace Owner or Admin connects their company's external web application or Custom CRM (for Staging or Production) to Repix by choosing one of three execution modes: zero-backend Browser Proxy (`browser_proxy`), zero-backend User Token Pass-Through (`user_token_passthrough`), or full Server Act-As (`server_act_as`). Repix validates that the target address is safe, generates scoped credentials (shown once on creation or rotation and encrypted at rest), and allows testing the connection handshake before enabling live traffic.

**Why this priority**: Every action definition, policy evaluation, and Copilot execution requires an authenticated, tenant-isolated External System record with validated network boundaries.

**Independent Test**: Register a Staging CRM in `browser_proxy`, upgrade it to `user_token_passthrough` with an identity endpoint, upgrade to `server_act_as` with generated credentials, verify raw secrets are never returned on subsequent reads, rotate secrets, verify private/internal URLs are rejected, and verify cross-workspace and Agent write attempts are refused.

**Acceptance Scenarios**:

1. **Given** an Owner or Admin, **When** they register an External System with a valid HTTPS base address and `browser_proxy` mode, **Then** the system is created with a unique public embed key, encrypted internal signing material, and an audit log entry.
2. **Given** an Owner or Admin, **When** they register or update a system with a private network, loopback, or cloud metadata address (such as `localhost` or `169.254.169.254`), **Then** the request is refused immediately with a clear security rejection error.
3. **Given** an Owner or Admin switches a system to `server_act_as` mode or requests credential rotation, **Then** fresh service and signing credentials are generated, returned once in that response, stored encrypted at rest, and never returned again on subsequent reads.
4. **Given** an Owner or Admin triggers a connection handshake test on a `server_act_as` system, **Then** Repix sends a signed verification ping and reports whether the target system responded cleanly along with latency and any safe failure reason.
5. **Given** an Agent in the workspace, **When** they inspect connected systems, **Then** they see read-only status metadata (name, environment, mode, status) without secrets or mutation actions; any direct write or rotation request is refused.
6. **Given** a member of Workspace A, **When** they attempt to read, modify, rotate secrets, or test a system belonging to Workspace B, **Then** access is refused.

---

### User Story 2 - Curate Actions via Manual Builder & OpenAPI 3.x Importer (Priority: P1)

An Owner or Admin defines the exact operations the AI Copilot may perform on a connected system — either manually for undocumented APIs or by importing an OpenAPI 3.0/3.1 JSON or YAML specification. Imported operations ALWAYS start disabled so no endpoint is exposed to AI by accident. Admins assign bilingual names, descriptions, risk tiers (`tier_0_read`, `tier_1_write_low`, `tier_2_write_high`, `tier_3_blocked`), required roles/permissions, server-bound parameters, request/response mappings, and strict output allowlists before enabling an action.

**Why this priority**: Curated, semantically described, allowlisted actions prevent LLM tool confusion, data over-exposure, and unauthorized writes across any backend framework (Laravel, Node, .NET, Spring Boot).

**Independent Test**: Import an OpenAPI 3.x specification containing 5 endpoints (GET, POST, DELETE), confirm all 5 are created as disabled with sensible suggested risk tiers, manually create 1 additional action, enable 2 curated actions with output allowlists and server-bound parameters, confirm duplicate slugs and stale versions are rejected, and confirm Agents can only read enabled actions.

**Acceptance Scenarios**:

1. **Given** a valid OpenAPI 3.0 or 3.1 JSON or YAML document, **When** an Owner or Admin imports it into a connected system, **Then** operations are parsed into Action Definitions with extracted input schemas and suggested risk tiers (`GET` as read, `POST/PUT/PATCH` as low-risk write, `DELETE` as high-risk write), and **100% of imported actions start disabled**.
2. **Given** an invalid or oversized OpenAPI document, **When** an import is attempted, **Then** it is refused cleanly with a clear validation error and zero partial records are committed.
3. **Given** an Owner or Admin creates or edits an action manually, **When** they specify bilingual labels, HTTP method, path template, input schema, request field mappings, response root path, error message path, server-bound parameters, required roles/permissions, and output allowlist, **Then** the action is saved with optimistic version tracking and audited.
4. **Given** an Owner or Admin attempts to update an action with a stale version, **Then** the update is refused with a version conflict error.
5. **Given** an Agent reads actions for a system, **Then** they see only enabled actions and cannot create, edit, enable, disable, or delete any action.

---

### User Story 3 - Execute Actions Safely Across All 3 Modes with SSRF Defense, HMAC Signing & Redaction (Priority: P1)

Internal Repix execution services invoke actions through one unified transport boundary that guarantees: (a) server-side requests validate resolved IP addresses against private/loopback/metadata ranges and reject redirects, (b) `server_act_as` calls include HMAC-SHA256 signatures, timestamps, user attribution, and idempotency keys, (c) `user_token_passthrough` calls verify user identity via the configured identity endpoint without persisting or logging user tokens, (d) `browser_proxy` generates signed, allowlist-restricted local fetch instructions, and (e) all responses are projected strictly through the action's output allowlist before reaching any LLM or log.

**Why this priority**: This security perimeter prevents SSRF, replay attacks, duplicate financial side effects, and PII leakage across all downstream Copilot runs (`016`–`018`).

**Independent Test**: Execute mock actions through `SafeHttpTransport` and `BrowserProxyTransport` verifying: private IP/DNS and 3xx redirects are blocked before connecting, HMAC signatures verify cleanly under constant-time comparison and fail on 1-byte tampering or expired timestamps, `Idempotency-Key` is attached on every execution, response fields outside `outputAllowlist` are stripped, and Level 1 instructions carry valid signatures restricted to the action's path.

**Acceptance Scenarios**:

1. **Given** a `server_act_as` action execution, **When** Repix dispatches the outbound request, **Then** it validates DNS resolution against private/loopback/metadata IP ranges, disables automatic redirects, enforces timeout and response size limits, injects server-bound parameters, signs the request with HMAC-SHA256 + timestamp + `Act-As` user + idempotency key, and projects the response strictly to `outputAllowlist`.
2. **Given** a `user_token_passthrough` execution, **When** Repix verifies the ephemeral employee token against `identityEndpoint`, **Then** it extracts verified user identity and roles without ever storing or logging the token, and forwards the token only for the scoped execution.
3. **Given** a `browser_proxy` execution, **When** Repix prepares a local execution instruction, **Then** it emits a signed instruction bound to the exact allowlisted path, HTTP method, redacted payload, and `outputAllowlist` so the browser loader enforces same-origin allowlist execution.
4. **Given** a target system returns a structured validation error (such as Laravel validation errors or RFC 7807 ProblemDetails), **When** Repix handles the non-2xx response, **Then** it extracts a clean human-readable message using `errorMessagePath` without leaking stack traces or internal headers.

### Edge Cases

- An OpenAPI spec contains `$ref` internal component schemas: local `#/components/schemas/...` references resolve cleanly without hanging on circular references.
- A target hostname resolves via DNS to both a public IP and a private IP (DNS rebinding / split-horizon): rejected if ANY resolved IP falls in a blocked range.
- A target endpoint returns a `302 Redirect` pointing to `http://169.254.169.254/...`: automatic redirects are disabled and 3xx responses are rejected safely.
- A target endpoint returns a 10 MB payload: reading stops at the 1 MB ceiling and fails cleanly with a response-too-large error.
- An Admin creates more than 20 External Systems or more than 100 Action Definitions per system in a workspace: refused with a clear limit error.
- An Action Definition has an empty `outputAllowlist`: response projection returns an empty safe summary (`{}`) rather than dumping the raw response body to an LLM!
- A `server_bound_param` collides with a user/LLM-supplied argument of the same name: the server-bound value ALWAYS overwrites it deterministically.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: Every External System and Action Definition MUST belong to a single workspace (`tenant_id`) and enforce cross-workspace isolation on all reads, mutations, imports, and executions.
- **FR-002**: Workspaces MUST support registering up to 20 External Systems (`staging` or `production`), each configured with an `executionMode` (`browser_proxy`, `user_token_passthrough`, `server_act_as`), validated `baseUrl`, `allowedDomains`, optional `identityEndpoint`, unique `publicKey`, and `status` (`active`, `disabled`).
- **FR-003**: System secrets (`serviceApiKey`, `jwtSigningSecret`, `signingSecret`) MUST be generated with cryptographic randomness, encrypted at rest with tenant- and system-bound `SecretBox` AAD context, returned only once on creation/rotation, and never returned on read or logged.
- **FR-004**: Owners and Admins MUST be able to create, update, disable, rotate secrets on, and test handshake connectivity for External Systems; Agents MUST only have read-only access to non-secret system metadata.
- **FR-005**: Workspaces MUST support up to 100 Action Definitions per External System, created either manually or via OpenAPI 3.0/3.1 JSON/YAML import (max 2 MB document).
- **FR-006**: Every Action Definition imported from OpenAPI MUST default to `isEnabled = false` and receive a safe default risk tier (`GET` → `tier_0_read`, `POST/PUT/PATCH` → `tier_1_write_low`, `DELETE` → `tier_2_write_high`).
- **FR-007**: Each Action Definition MUST store bilingual display names (`displayNameAr`, `displayNameEn`), description, HTTP method, path template, JSON Schema input definition, optional declarative `requestMapping`, `responseRootPath`, `errorMessagePath`, `serverBoundParams`, `lookupBindings`, `outputAllowlist`, `riskTier`, `requiredRoles`, `requiredPermissions`, `isEnabled`, and optimistic `version`.
- **FR-008**: All outbound server HTTP requests MUST validate target URLs and resolved DNS IP addresses against private, loopback, link-local, CGNAT, and metadata IPv4/IPv6 ranges, verify hostname membership in `allowedDomains`, forbid automatic redirects, enforce HTTPS in production, cap timeouts (15s default), and cap response bodies (1 MB).
- **FR-009**: Outbound `server_act_as` requests MUST include `Authorization`, `X-Repix-Act-As-User`, `X-Repix-Act-As-Roles`, optional `X-Repix-Approved-By`, `X-Repix-Timestamp`, `X-Repix-Idempotency-Key`, and `X-Repix-Signature` (`v1=<HMAC-SHA256>`), verified with constant-time comparison and a ±300s replay window.
- **FR-010**: `OutputRedactor` MUST extract data from `responseRootPath` and return ONLY fields listed in `outputAllowlist`; an empty allowlist MUST return an empty safe object rather than raw data.
- **FR-011**: `BrowserProxyTransport` MUST produce cryptographically signed local fetch instructions bound to the exact allowlisted action path, method, redacted payload, and output allowlist.
- **FR-012**: Every External System creation, update, secret rotation, handshake test, Action Definition creation/edit/enable/disable/delete, and OpenAPI import MUST record an audit log entry without secret values.

### Key Entities

- **External System**: A tenant's connected web app or CRM (Staging/Production) holding its execution mode, network allowlist, public embed key, encrypted credentials, and version.
- **Action Definition**: A curated, tenant-scoped operation on an External System with schema, risk tier, RBAC requirements, declarative request/response mapping, server-bound parameters, and output allowlist.
- **Execution Instruction / Result**: Normalized transport request/response contract shared across `BrowserProxyTransport` and `SafeHttpTransport`.

## Success Criteria _(mandatory)_

- **SC-001**: Importing a 20-endpoint OpenAPI 3.x spec creates all 20 actions as disabled in under 2 seconds with zero unintended enabled endpoints.
- **SC-002**: 100% of SSRF test targets (loopback, private IPv4/IPv6, cloud metadata, non-HTTPS in production, unallowlisted domains, and 3xx redirects) are blocked prior to connecting or following redirects.
- **SC-003**: 100% of `server_act_as` signatures pass constant-time verification when unaltered and fail when any byte of payload, path, user, or timestamp is modified or stale beyond 300 seconds.
- **SC-004**: 100% of response fields outside `outputAllowlist` are stripped prior to returning results to callers.
- **SC-005**: 100% of cross-workspace access attempts and Agent mutation attempts are refused across all routes.

## Assumptions

- Localhost / HTTP targets are strictly blocked in `NODE_ENV=production`; in `development`/`test`, SSRF unit tests verify blocking explicitly while integration tests can inject mock fetch/DNS resolvers without weakening production defaults.
- OpenAPI 2.0 (Swagger 2) conversion and MCP Server introspection are deferred to Phase 2; MVP targets OpenAPI 3.0 / 3.1 JSON and YAML plus Manual Action Builder.
- Admin UI for Action Studio will ship in `018-embedded-copilot-widget` (consuming the exact REST endpoints built in `015`).

## Out of Scope

- Policy Engine evaluation, conditional escalation rules (`ActionPolicyRule`), confirmation tokens, and Tier 2 manager approvals (`016-policy-and-approvals`).
- Copilot LLM Planner loop, Host JWT session runtime, and SSE streaming (`017-copilot-runtime-sse`).
- Embedded `<iframe>` Widget SDK and Action Studio Web UI (`018-embedded-copilot-widget`).
- Private Network Tunnel Agent (`PrivateTunnelTransport` — Phase 2).
