# HTTP & Shared Contract Specification (`001-auth-workspace`)

All endpoints are served under `/api/v1` and return JSON. Errors conform to `ApiErrorBody` in `@repix/contracts`.

## Security & Session Conventions

- **Session Cookie**: `repix_session=<opaque-base64url>; HttpOnly; Path=/api; SameSite=Lax; Max-Age=2592000` (+ `Secure` when `NODE_ENV=production`).
- **CSRF Header**: All state-mutating requests (`POST`, `PATCH`, `PUT`, `DELETE`) under `/api/v1/*` require `X-Repix-Client: web` (verified by a global guard/middleware alongside CORS `Origin` validation).
- **Standard Error Codes** (added to `@repix/contracts`):
  - `VALIDATION_ERROR` (`400`)
  - `INVALID_CREDENTIALS` (`401`)
  - `UNAUTHENTICATED` (`401`)
  - `TENANT_ACCESS_DENIED` (`403`)
  - `WORKSPACE_SLUG_TAKEN` (`409`)
  - `EMAIL_ALREADY_REGISTERED` (`409`)
  - `RESET_TOKEN_INVALID` (`400`)
  - `RATE_LIMITED` (`429`)

---

## Shared DTO Types (`@repix/contracts`)

```ts
export const LanguageCode = {
  Arabic: 'ar',
  English: 'en',
} as const;
export type LanguageCode = (typeof LanguageCode)[keyof typeof LanguageCode];

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  preferredLanguage: LanguageCode;
}

export interface WorkspaceSummaryDto {
  id: string;
  name: string;
  slug: string;
  defaultLanguage: LanguageCode;
  timezone: string;
  role: TenantRole;
}

export interface SessionStateDto {
  user: AuthUserDto;
  activeWorkspace: WorkspaceSummaryDto | null;
  workspaces: WorkspaceSummaryDto[];
}
```

---

## Endpoints

### 1. `POST /api/v1/auth/register`

Creates a new `User` account, optionally creates their initial `Tenant` workspace + `Owner` membership in the same database transaction (`User Story 1`), and issues a `repix_session` cookie.

- **Rate limit**: 5 req / min / IP
- **Request body**:
  ```json
  {
    "fullName": "Ahmed Khairy",
    "email": "ahmed@example.com",
    "password": "correct-horse-battery",
    "preferredLanguage": "ar",
    "workspace": {
      "name": "Noor Clinic",
      "slug": "noor-clinic",
      "defaultLanguage": "ar",
      "timezone": "Africa/Cairo"
    }
  }
  ```
  _(`workspace` is optional; if omitted, `activeWorkspace` is `null` and `workspaces` is `[]`, guiding the user to `/onboarding/workspace`.)_
- **Responses**:
  - `201 Created` → `SessionStateDto` + `Set-Cookie: repix_session=...`
  - `400 Bad Request` → `VALIDATION_ERROR`
  - `409 Conflict` → `EMAIL_ALREADY_REGISTERED` or `WORKSPACE_SLUG_TAKEN`
  - `429 Too Many Requests` → `RATE_LIMITED`

---

### 2. `POST /api/v1/auth/login`

Authenticates an existing user, selects their most recent active workspace membership (if any), records `auth.login_succeeded` / `auth.login_failed` in `audit_logs`, and sets `repix_session`.

- **Rate limit**: 10 req / min / IP
- **Request body**:
  ```json
  {
    "email": "ahmed@example.com",
    "password": "correct-horse-battery"
  }
  ```
- **Responses**:
  - `200 OK` → `SessionStateDto` + `Set-Cookie: repix_session=...`
  - `401 Unauthorized` → `{ "code": "INVALID_CREDENTIALS", "message": "Invalid email or password." }` (identical payload and timing profile whether email exists, password mismatches, or account is suspended — `FR-004`, `SC-003`)
  - `429 Too Many Requests` → `RATE_LIMITED`

---

### 3. `POST /api/v1/auth/logout`

Revokes the current server-side `Session` (`revoked_at = now()`), writes `auth.logged_out` audit event, and clears `repix_session`.

- **Auth**: `SessionAuthGuard`
- **Responses**:
  - `204 No Content` + cleared `repix_session` cookie
  - `401 Unauthorized` → `UNAUTHENTICATED`

---

### 4. `GET /api/v1/auth/me`

Returns the current authenticated user, verified active workspace (null if none or if prior active membership was revoked), and list of active workspace memberships.

- **Auth**: `SessionAuthGuard`
- **Responses**:
  - `200 OK` → `SessionStateDto`
  - `401 Unauthorized` → `UNAUTHENTICATED`

---

### 5. `POST /api/v1/auth/forgot-password`

Issues a single-use 60-minute recovery token if an active user exists for `email` and dispatches recovery instructions via `MailSender`. Always returns the exact same `202 Accepted` response regardless of whether the email exists (`FR-004`, `SC-003`).

- **Rate limit**: 5 req / min / IP
- **Request body**:
  ```json
  {
    "email": "ahmed@example.com"
  }
  ```
- **Responses**:
  - `202 Accepted` → `{ "accepted": true }`

---

### 6. `POST /api/v1/auth/reset-password`

Consumes a valid unexpired recovery token, updates `password_hash`, sets `consumed_at = now()`, and revokes **all** active sessions (`sessions.revoked_at = now()`) for that user in a single transaction (`FR-007`, `SC-004`).

- **Rate limit**: 5 req / min / IP
- **Request body**:
  ```json
  {
    "token": "<raw-reset-token>",
    "newPassword": "new-strong-password-123"
  }
  ```
- **Responses**:
  - `200 OK` → `{ "reset": true }` (also clears any `repix_session` cookie on the caller)
  - `400 Bad Request` → `RESET_TOKEN_INVALID` (expired, unknown, or already consumed) or `VALIDATION_ERROR`

---

### 7. `POST /api/v1/workspaces`

Creates a new `Tenant` workspace, assigns the caller as `owner` in `tenant_members`, updates the caller's current `session.activeTenantId` to the new workspace, and logs `workspace.created`.

- **Auth**: `SessionAuthGuard`
- **Request body**:
  ```json
  {
    "name": "Noor Clinic",
    "slug": "noor-clinic",
    "defaultLanguage": "ar",
    "timezone": "Africa/Cairo"
  }
  ```
  _(`slug` is optional; if omitted, a unique slug is generated from `name` with random suffix fallback.)_
- **Responses**:
  - `201 Created` → `WorkspaceSummaryDto`
  - `409 Conflict` → `WORKSPACE_SLUG_TAKEN`

---

### 8. `GET /api/v1/workspaces`

Lists workspaces where the authenticated user holds an `active` membership (`FR-011`).

- **Auth**: `SessionAuthGuard`
- **Responses**:
  - `200 OK` → `{ "items": WorkspaceSummaryDto[] }`

---

### 9. `GET /api/v1/workspaces/:workspaceId`

Returns workspace summary for `:workspaceId` **only** if the caller holds an active membership in `:workspaceId`. Otherwise denies with `403 TENANT_ACCESS_DENIED` and writes `workspace.access_denied` to `audit_logs` (`User Story 3`, `SC-002`).

- **Auth**: `SessionAuthGuard` + `WorkspaceMembershipGuard`
- **Responses**:
  - `200 OK` → `WorkspaceSummaryDto`
  - `403 Forbidden` → `TENANT_ACCESS_DENIED`

---

### 10. `POST /api/v1/workspaces/:workspaceId/switch`

Switches the caller's `session.activeTenantId` to `:workspaceId` after verifying active membership (`User Story 3`), recording `workspace.switched` (or `workspace.access_denied` on unauthorized attempt).

- **Auth**: `SessionAuthGuard` + `WorkspaceMembershipGuard`
- **Responses**:
  - `200 OK` → `SessionStateDto`
  - `403 Forbidden` → `TENANT_ACCESS_DENIED`
