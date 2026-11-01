# Implementation Plan: Contacts & Conversations Core

**Branch**: `009-conversations-core` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add a `conversations` module with three tables and an ingestion service that becomes the webhook event handler.

## Technical Context

**Storage**: PostgreSQL: `contacts`, `conversations`, `messages`, and four enums

**Testing**: Policy unit tests; e2e through the handler and the webhook pipeline

## Constitution Check

- **I. Tenant Isolation**: **PASS** — `tenant_id` on every row, a routed-tenant check, cross-tenant tests.
- **IV. Reliable Processing**: **PASS** — unique constraints make reprocessing safe; conditional updates keep ordering.
- **VI. Human Control**: **PASS** — `status` and `version` are in place for F12's stale-job checks.
- **VII. Modular Monolith**: **PASS with a deviation** — the module map lists `contacts`, `conversations`, and `messages` separately. One event writes all three in one transaction, so one module owns them until a reason to split appears.

## Structure

```text
apps/api/src/modules/conversations/
apps/api/test/conversations.e2e-spec.ts
```
