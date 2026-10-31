# HTTP API Contract: Google Sign-In & Workspace Session

**Base Prefix**: `/api/v1`

## 1. Google OAuth Endpoints

### `GET /api/v1/auth/google/start`

- **Auth**: Public (`@Public()`), rate-limited (`20` requests / `60s` per IP).
- **Query Parameters**:
  - `lang` _(optional)_: `'ar' | 'en'` — preferred UI language for newly created user profiles (defaults to `'ar'`).
- **Behavior**:
  - If `GOOGLE_CLIENT_ID` or `GOOGLE_CLIENT_SECRET` is unconfigured, responds `302 Found` → `${WEB_ORIGIN}/login?error=oauth_not_configured`.
  - Generates 256-bit `state` and 256-bit PKCE `codeVerifier` (`S256` `code_challenge`).
  - Sets `HttpOnly; SameSite=Lax; Path=/api/v1/auth/google; Max-Age=600` HMAC-signed cookie `repix_oauth_state`.
  - Responds `302 Found` → `https://accounts.google.com/o/oauth2/v2/auth?...`.

### `GET /api/v1/auth/google/callback`

- **Auth**: Public (`@Public()`), rate-limited (`20` requests / `60s` per IP).
- **Query Parameters**:
  - `code` _(optional)_: Authorization code from Google.
  - `state` _(optional)_: Anti-CSRF state token echoed by Google.
  - `error` _(optional)_: OAuth error code (e.g., `access_denied` when user cancels consent).
- **Behavior**:
  - Always clears `repix_oauth_state` cookie immediately (single-use).
  - If `error` is present → `302 Found` → `${WEB_ORIGIN}/login?error=oauth_cancelled`.
  - If `code` or `state` is missing, `repix_oauth_state` cookie is missing/expired/tampered, or `state` hash mismatches → audits `auth.google_callback_rejected` and redirects `302 Found` → `${WEB_ORIGIN}/login?error=oauth_failed`.
  - Exchanges `code` + `codeVerifier` via `GoogleOAuthClient`:
    - If Google returns `emailVerified !== true` → audits `auth.google_callback_rejected` (`reason: 'unverified_email'`) and redirects `302 Found` → `${WEB_ORIGIN}/login?error=unverified_email`.
    - If matched Repix user has `status !== 'active'` → audits `auth.google_callback_rejected` (`reason: 'account_disabled'`) and redirects `302 Found` → `${WEB_ORIGIN}/login?error=account_disabled`.
  - Creates server-backed `Session`, sets `repix_session` `HttpOnly` cookie, audits `auth.google_register` or `auth.google_login`, and responds `302 Found`:
    - `${WEB_ORIGIN}/app` when `activeWorkspace !== null`
    - `${WEB_ORIGIN}/onboarding/workspace` when `activeWorkspace === null`

## 2. Retained Session & Workspace Endpoints

| Method & Path                        | Auth & Guards                         | Description                                                       |
| :----------------------------------- | :------------------------------------ | :---------------------------------------------------------------- |
| `GET /api/v1/auth/me`                | `SessionAuthGuard`                    | Returns `SessionStateDto` (`user` with `avatarUrl`, workspaces)   |
| `POST /api/v1/auth/logout`           | `CsrfHeaderGuard`, `SessionAuthGuard` | Revokes current server session & clears `repix_session` cookie    |
| `POST /api/v1/auth/active-workspace` | `CsrfHeaderGuard`, `SessionAuthGuard` | Switches `activeTenantId` after verifying active `tenant_members` |
| `POST /api/v1/workspaces`            | `CsrfHeaderGuard`, `SessionAuthGuard` | Creates isolated `Tenant` + `Owner` membership & activates it     |
| `GET /api/v1/workspaces`             | `SessionAuthGuard`                    | Lists caller's active workspace memberships                       |

## 3. Removed Legacy Password Endpoints

The following endpoints from `001-auth-workspace` are removed and return `404 Not Found`:

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/password/forgot`
- `POST /api/v1/auth/password/reset`

## 4. Shared Contracts (`@repix/contracts`)

- `AuthenticatedUserDto`: adds optional `avatarUrl?: string | null`.
- `OAuthLoginErrorCode`: `'oauth_cancelled' | 'oauth_failed' | 'unverified_email' | 'account_disabled' | 'oauth_not_configured'`.
- Password-only request DTOs (`RegisterInput`, `LoginInput`, `ForgotPasswordInput`, `ResetPasswordInput`) are removed so `@repix/contracts` reflects the active Google-only authentication contract cleanly.
