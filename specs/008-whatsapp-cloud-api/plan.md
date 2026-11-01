# Implementation Plan: WhatsApp Cloud API Provider & POC

**Branch**: `008-whatsapp-cloud-api` | **Date**: 2026-11-01 | **Spec**: [spec.md](./spec.md)

## Summary

Implement `WhatsAppProvider` behind the `006` contract, register it when Meta settings exist, and add a developer POC script to connect the test number, check health, and send a reply.

## Technical Context

**Primary Dependencies**: Node `fetch`. No new dependencies.

**Storage**: None new.

**Testing**: Contract suite with synthetic Meta-shaped fixtures and a stubbed `fetch`; live POC.

## Constitution Check

- **II. Security**: **PASS** — constant-time checks, token only in a header, encrypted storage, synthetic fixtures.
- **III. Provider Abstraction**: **PASS** — Meta shapes stay in `providers/whatsapp/`; behavior is verified live rather than assumed.
- **IV. Reliable Processing**: **PASS with a gap** — the Cloud API has no idempotency key, so duplicate-send protection waits for F09's outbound attempts record.

## Structure

```text
apps/api/src/modules/channels/providers/whatsapp/
apps/api/src/scripts/whatsapp-poc.ts
```
