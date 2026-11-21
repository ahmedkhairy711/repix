# Feature Specification: Vercel Web Deployment, Cross-Origin Sessions & Production Error Reporting (031)

**Feature Branch**: `feat/vercel-deploy-and-observability` (031-vercel-deployment-and-error-tracking)  
**Created**: 2026-11-21  
**Status**: In Progress

## Overview

When deploying Repix with `@repix/web` hosted on **Vercel** and `@repix/api` hosted on a persistent Docker platform (Railway / Render / Fly.io — required for BullMQ webhook workers and long-lived SSE streams), three concrete production requirements must work cleanly out of the box:

1. **Vercel Monorepo SPA & Widget Hosting (`apps/web/vercel.json`):** Build `@repix/contracts`, `@repix/copilot-widget`, and `@repix/web`, rewrite SPA routes to `/index.html`, serve immutable `/assets/*`, expose `/copilot-widget.v1.js` with CORS headers, and keep `/embed/copilot` embeddable inside host CRMs.
2. **Cross-Origin API, SSE & Session Cookies:**
   - Ensure every frontend API & SSE URL (including `useInboxEvents`) uses `resolveApiUrl(...)` with trailing slashes normalized.
   - Support `SESSION_COOKIE_SAME_SITE` (`lax` | `none`), optional `SESSION_COOKIE_DOMAIN`, and `TRUST_PROXY` on `@repix/api` so session cookies and IP-based rate-limiting work accurately behind Vercel + Railway/Render/Cloudflare.
3. **Zero-Dependency Sentry Error Reporting (`SENTRY_DSN`):**
   - Validate optional `SENTRY_DSN` in `env.validation.ts` and report unhandled 5xx exceptions from `ApiExceptionFilter` via Sentry's official Envelope HTTP endpoint (`fetch` + timeout), stripping all PII, tokens, and cookies.
