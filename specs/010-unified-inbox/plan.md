# Implementation Plan: Unified Inbox & Manual Reply

**Branch**: `010-unified-inbox` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add inbox endpoints and an outbound send queue to the `conversations` module, and an Inbox screen to the web app.

## Technical Context

**Storage**: Four columns on `messages` (sender, client message ID, send attempts, send claim)

**Testing**: API e2e with a real queue; screen tests; browser checks for accessibility and layout

## Constitution Check

- **I. Tenant Isolation**: **PASS** — every query is scoped by the session's workspace; cross-tenant tests.
- **IV. Reliable Processing**: **PASS with a gap** — sends are queued, claimed, retried, and swept. WhatsApp has no idempotency key, so a crash after acceptance can repeat a send.
- **VII. Modular Monolith**: **PASS with a deviation** — the module map lists `inbox/` separately. Its reads and sends use the conversation tables directly, so they live in `conversations/`.
- **IX. Accessibility & RTL**: **PASS** — checked with axe in both languages and themes.

## Structure

```text
packages/contracts/src/inbox.ts
apps/api/src/common/queue/queue.util.ts
apps/api/src/modules/conversations/
apps/api/test/inbox.e2e-spec.ts
apps/web/src/features/inbox/
```
