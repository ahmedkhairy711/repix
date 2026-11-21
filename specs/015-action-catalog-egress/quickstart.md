# Quickstart Validation Guide: Action Catalog & Safe Egress (`015-action-catalog-egress`)

## Automated Verification

```bash
pnpm --filter @repix/api test
DATABASE_URL=postgresql://repix:repix@localhost:5433/repix_test?schema=public pnpm --filter @repix/api test:e2e -- test/action-catalog.e2e-spec.ts
```

Expected outcomes:

- `ssrf-guard.spec.ts`: blocks loopback, private IPv4/IPv6, cloud metadata `169.254.169.254`, IPv4-mapped IPv6, non-allowlisted domains, non-HTTPS in production, and 3xx redirects.
- `hmac-signer.spec.ts`: verifies canonical signing, constant-time validation, 1-byte tamper rejection, and ±300s replay rejection.
- `output-redactor.spec.ts`: verifies `responseRootPath` extraction, strict `outputAllowlist` projection, fail-closed empty allowlist, and Laravel / RFC 7807 error extraction.
- `openapi-importer.spec.ts`: parses OpenAPI 3.0/3.1 JSON & YAML, resolves local `$ref` safely without infinite cycles, assigns safe default risk tiers, and leaves 100% of imported actions `isEnabled: false`.
- `safe-http.transport.spec.ts` & `browser-proxy.transport.spec.ts`: validates Level 1 signed local fetch instructions, Level 2 ephemeral token `/api/me` verification, and Level 3 `HMAC Act-As` execution + server-bound parameter override.
- `action-catalog.e2e-spec.ts`: validates all HTTP routes, secret encryption & one-time reveal, Agent read-only filtering, and cross-workspace isolation.
