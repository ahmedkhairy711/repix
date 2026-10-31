# Phase 0 Research: Google Sign-In Authentication & Workspace Onboarding

**Feature**: `002-google-oauth`
**Date**: 2026-11-01

## 1. Google OAuth 2.0 / OIDC Handshake Architecture

- **Decision**: Implement standard **OAuth 2.0 Authorization Code Flow with PKCE (`S256`)** and a short-lived, HMAC-SHA256-signed `HttpOnly` browser state cookie (`repix_oauth_state`, 10-minute TTL, `SameSite=Lax`, `Path=/api/v1/auth/google`) directly inside `@repix/api` using Node 24's built-in `node:crypto` and `fetch`, behind a DI-injected `GoogleOAuthClient` port (`GOOGLE_OAUTH_CLIENT`).
- **Rationale**:
  - Zero new runtime npm packages required (complies with Repix Constitution §VII & Technology Constraints requiring an ADR for new runtime dependency categories).
  - Binding `stateHash` + PKCE `codeVerifier` inside an HMAC-signed `HttpOnly` cookie prevents Login CSRF, authorization-code interception, and replay attacks without requiring stateful pre-auth database rows.
  - Abstracting Google's HTTP endpoints behind `GOOGLE_OAUTH_CLIENT` follows Constitution §III (Provider Abstraction) and enables deterministic, offline Supertest E2E tests covering happy paths, unverified emails, cancelled flows, tampered states, disabled accounts, and cross-tenant isolation.
- **Alternatives considered**:
  - _Client-side Google Identity Services (GIS) popup token flow_: Rejected because third-party iframe/FedCM popups can be blocked by strict privacy browsers, complicate mobile WebViews, and split session creation from standard `SameSite=Lax` top-level redirect cookies.
  - _Adding `passport` + `passport-google-oauth20`_: Rejected as unnecessary framework weight (`passport` mutates Express `req`, relies on legacy callbacks, and lacks native PKCE without extra plugins).

## 2. Account Linking & Passwordless User Schema Migration

- **Decision**:
  - Make `users.password_hash` nullable (`String?`), add `users.avatar_url` (`String?`) and `users.email_verified_at` (`DateTime?`), and introduce `oauth_accounts` (`id`, `user_id`, `provider`, `provider_account_id`, `email`, `created_at`, `updated_at`) with `@@unique([provider, providerAccountId])` and `@@unique([userId, provider])`.
  - Match incoming Google identities in strict priority order:
    1. Existing `OAuthAccount` by `(provider = 'google', providerAccountId = sub)`.
    2. Existing `User` by normalized email **only if** Google asserts `email_verified === true` (creates the `OAuthAccount` link atomically).
    3. New `User` (`passwordHash: null`, `emailVerifiedAt: now()`) + `OAuthAccount`.
- **Rationale**:
  - Non-destructive additive schema evolution (Constitution: no destructive migrations without rollback plan).
  - Requiring `email_verified === true` before linking prevents pre-hijacking / unverified-email takeover attacks.
  - Matching by immutable Google `sub` (`providerAccountId`) first ensures account continuity even if a Google Workspace admin renames a user's primary email address later.
- **Alternatives considered**:
  - _Dropping `password_hash` and `password_reset_tokens` tables immediately_: Rejected to keep migration additive and reversible; password HTTP endpoints and UI routes are removed cleanly while existing rows remain valid.

## 3. Removal of Email/Password Surface & Legacy Route Handling

- **Decision**:
  - Remove `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/password/forgot`, and `POST /api/v1/auth/password/reset` from `AuthController`.
  - Retain `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`, `POST /api/v1/auth/active-workspace`, `POST /api/v1/workspaces`, and `GET /api/v1/workspaces`.
  - On `@repix/web`, replace the email/password form on `/login` with the localized "Continue with Google" CTA + OAuth error/cancellation alerts, and redirect `/register`, `/forgot-password`, and `/reset-password` to `/login` (`replace`).
- **Rationale**:
  - Matches the explicit product decision to use **Google Sign-In only** (no password creation or recovery burden).
  - First-time owners who authenticate with Google have `activeWorkspace: null` and are automatically routed by `GuestRoute` / callback redirect to `/onboarding/workspace` (`CreateWorkspacePage`), preserving atomic `Tenant` + `Owner` creation.

## 4. Redacting OAuth Query Secrets from Structured HTTP Logs

- **Decision**: Add URL query parameter sanitization in `apps/api/src/common/logging/pino-config.ts` so `code`, `state`, and `token` query parameters on incoming callback URLs are logged as `[REDACTED]`, alongside existing header/cookie/body redaction paths.
- **Rationale**:
  - OAuth 2.0 redirects deliver `code` and `state` in the request URL (`GET /api/v1/auth/google/callback?code=...&state=...`). Standard `pino-http` serializers log `req.url` verbatim unless sanitized, which would violate Constitution §II ("Logs MUST redact tokens, credentials and personal data").
