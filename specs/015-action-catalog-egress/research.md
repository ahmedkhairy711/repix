# Research: Action Catalog, OpenAPI Importer & Safe Egress (`015-action-catalog-egress`)

**Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md) | **ADR**: [ADR-0004](../../docs/adr/0004-embedded-copilot-iframe-and-execution-modes.md)

## Decision 1: SSRF Protection & DNS Pinning

- **Decision**: Implement a dedicated `ssrf-guard.ts` validating: (1) protocol (`https:` required in production, `http:`/`https:` in dev/test), (2) hostname blocklist (`localhost`, `*.local`, `*.internal`) and explicit `allowedDomains` match, (3) `dns.lookup(hostname, { all: true })` verifying **every** returned IPv4/IPv6 address (including IPv4-mapped IPv6 `::ffff:...`) is outside private/loopback/link-local/CGNAT/metadata ranges, and (4) `redirect: 'manual'` rejecting all 3xx responses.
- **Rationale**: Prevents both direct private IP probing and DNS-rebinding / HTTP-302 redirect SSRF attacks with zero extra proxy infrastructure.

## Decision 2: OpenAPI 3.x Parsing (`yaml` package)

- **Decision**: Parse JSON natively and YAML via the lightweight `yaml` npm package, then resolve local `#/components/schemas/...` and `#/components/parameters/...` references with cycle detection (max depth 10). Reject documents > 2 MB or > 100 operations.
- **Rationale**: Avoids bloated Swagger parser dependency trees that execute remote `$ref` fetches (which would itself be an SSRF vector!). Only local `#/...` refs are ever resolved.

## Decision 3: Output Allowlist Redaction (Fail-Closed)

- **Decision**: `OutputRedactor` navigates `responseRootPath` (simple dotted path like `$.data.items` or `data.items`), then copies ONLY fields listed in `outputAllowlist` (supporting dot-notation nested fields and arrays). If `outputAllowlist` is empty, returns `{}` (fail-closed) so no unreviewed PII/secrets ever reach the LLM.
- **Rationale**: Aligns with Constitution §II (Security & Privacy by Default) and cuts LLM token cost by 60–80%.

## Decision 4: HMAC Signing Canonical Format

- **Decision**: Canonical signing string: `${timestamp}.${METHOD}.${pathWithLeadingSlash}.${actAsUserId}.${sha256Hex(rawBody)}`, signed with `HMAC-SHA256(signingSecret)` formatted as `v1=<hex>`. Verified using `crypto.timingSafeEqual` with a ±300 second replay window.
- **Rationale**: Simple enough to implement in 15 lines in Laravel PHP, Node.js, .NET, Spring Boot, or Python while protecting method, path, user identity, payload integrity, and replay freshness.
