# Implementation Plan: Webhook Event Ingestion & Queue

**Branch**: `007-webhook-ingestion` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add a `webhook-events` module: public signed endpoints, durable event storage, a BullMQ worker with retries and a recovery sweep, and tenant-scoped failed-event inspection and replay.

## Technical Context

**Language/Version**: TypeScript strict on Node.js 24

**Primary Dependencies**: `bullmq` and its client `ioredis` (Redis and BullMQ are already named by the constitution, so no ADR). Used directly; a Nest wrapper adds nothing here.

**Storage**: PostgreSQL: one table and one enum. Redis for jobs.

**Testing**: Vitest, Supertest, real Redis for the end-to-end path. CI gains a Redis service.

**Constraints**: No handler work in the request; no payloads in logs or responses

**Scale/Scope**: 4 endpoints, 1 worker, no UI

## Constitution Check

- **I. Tenant Isolation**: **PASS** — inspection is tenant-scoped with negative tests. `tenant_id` is nullable only for `invalid` and `unroutable` events, which have no owner until routed and are never exposed through tenant APIs.
- **II. Security & Privacy**: **PASS** — signature first, raw bytes, error names only. Retention is an open PDPL item.
- **III. Provider Abstraction**: **PASS** — all parsing and the subscription check stay behind the contract.
- **IV. Reliable Processing**: **PASS** — the pipeline order is the constitution's, with unique constraints, retries, and replay.
- **VII. Modular Monolith**: **PASS** — channels are reached through `ChannelsService`.
- **VIII. Tests**: **PASS** — signature, idempotency, duplicate, retry, and failed-job tests.

## Design Decisions

- **Workers re-parse the stored raw payload**, so there is one source of truth and no second serialized format.
- **Attempts live on the row**, not the job, so duplicate jobs cannot extend the retry budget.
- **Producer connection fails fast** (`enableOfflineQueue: false` and a 2-second limit), so Redis outages cannot hang the webhook response.

## Structure

```text
packages/contracts/src/webhook-events.ts
apps/api/src/modules/webhook-events/
apps/api/test/webhook-events.e2e-spec.ts
```
