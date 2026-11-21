# Feature Specification: Copilot Security Hardening & Public Legal Pages (030)

**Feature Branch**: `feat/knowledge-base` (030-copilot-security-hardening-and-legal-pages)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

Before launching the Repix Pilot to real businesses (and submitting Google OAuth Consent Screen + Meta App Review), we close three concrete Copilot security hardening gaps and ship bilingual public legal pages:

1. **Strict Actor Ownership & State Machine on `submitLocalFetchResult`:** Enforce `executionMode === 'browser_proxy'`, `requestedByExternalUserId === ctx.actor.externalUserId`, and `status === 'awaiting_local_fetch'` so completed executions or cross-user local fetch results cannot be replayed or forged.
2. **Backend `Origin` Allowlist Verification on Copilot Runtime Endpoints:** When a browser `Origin` header is present on `/api/v1/copilot/*`, verify it matches either the registered system's `allowedDomains` / `baseUrl` host or Repix's configured `WEB_APP_URL` / `CORS_ORIGINS` (plus local loopback only when `ALLOW_LOCAL_DEV_EGRESS=true` outside production). Reject unauthorized origins with `403 Forbidden`.
3. **Origin-Locked Widget `postMessage` Bridge:** Lock `hostOriginRef` on `REPIX_INIT` in `use-host-bridge.ts` and send subsequent host messages to that exact origin while ignoring spoofed messages from mismatched origins.
4. **Public Bilingual Legal Pages (`/privacy` and `/terms`):** Add clean, accessible Arabic/English Privacy Policy and Terms of Service pages linked from `/login`, ready for Google OAuth and Meta App Review.
