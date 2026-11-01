# Implementation Plan: Inbox Images, Unread Tracking & Alerts

**Branch**: `011-inbox-media-unread` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add `fetchMedia` to the provider contract, an image endpoint that streams without storing, a per-member read-state table with unread counts, and inbox, menu, title, and notification signals in the web app.

## Constitution Check

- **I. Tenant Isolation**: **PASS** — media and read state are workspace-scoped with negative tests.
- **II. Security & Privacy**: **PASS** — host allowlist, size and type limits, no media stored, generic notifications.
- **III. Provider Abstraction**: **PASS** — Meta's two-step media download stays inside the WhatsApp provider.

## Structure

```text
apps/api/src/modules/channels/providers/whatsapp/whatsapp.provider.ts
apps/api/src/modules/conversations/conversations.service.ts
apps/api/prisma/migrations/20261101170000_add_conversation_read_states/
apps/web/src/features/inbox/use-unread-conversations.ts
apps/web/src/features/inbox/notifications-toggle.tsx
```
