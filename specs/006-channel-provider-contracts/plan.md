# Implementation Plan: Channel Provider Contracts & Encrypted Channel Store

**Branch**: `006-channel-provider-contracts` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add a `channels` module with the provider contract, normalized events, a provider registry, an encrypted credential store, and a read-only list endpoint. A fake provider and reusable contract suite live under `apps/api/test/support/`.

## Technical Context

**Language/Version**: TypeScript strict on Node.js 24

**Primary Dependencies**: NestJS, Prisma, `node:crypto`. No new dependencies.

**Storage**: PostgreSQL: two additive tables and two enums

**Testing**: Vitest unit and contract tests, Supertest e2e with cross-tenant negatives

**Constraints**: No Meta calls, no secrets in logs or audit, tenant scoping on every query

**Scale/Scope**: 1 endpoint, 1 service, no UI

## Constitution Check

- **I. Tenant Isolation**: **PASS** — `tenant_id` on both tables, scoped queries, authenticated data binds ciphertext to its tenant and channel, negative tests.
- **II. Security & Privacy**: **PASS** — AES-256-GCM, key outside the database, required in production, log redaction added.
- **III. Provider Abstraction**: **PASS** — the contract is the only surface; no Meta behavior is assumed.
- **IV. Reliable Processing**: **PASS** — the contract requires raw-byte verification, stable event IDs, and send idempotency keys; the pipeline is F07.
- **VII. Modular Monolith**: **PASS** — the module exports services only.
- **VIII. Tests**: **PASS** — contract suite, role matrix, cipher tamper tests.

## Structure

```text
packages/contracts/src/channels.ts
apps/api/src/common/crypto/secret-box.ts
apps/api/src/modules/channels/
  contracts/channel-provider.ts
  channel-provider.registry.ts
  channels.service.ts
  channels.controller.ts
  channels.module.ts
apps/api/test/support/
  fake-channel-provider.ts
  channel-provider-contract-suite.ts
apps/api/test/channels.e2e-spec.ts
```
