# Implementation Plan: Leads & Activities

**Branch**: `012-leads` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Add a `leads` module with `leads` and `lead_activities`, conversation-scoped create and read, updates with version checks, notes, and a list; add a lead panel in the inbox and a Leads page.

## Constitution Check

- **I. Tenant Isolation**: **PASS** — every query is workspace-scoped; negative tests.
- **VII. Modular Monolith**: **PASS** — conversations are reached through `ConversationsService.conversationRef`.

## Structure

```text
packages/contracts/src/leads.ts
apps/api/src/modules/leads/
apps/api/test/leads.e2e-spec.ts
apps/web/src/features/leads/
```
