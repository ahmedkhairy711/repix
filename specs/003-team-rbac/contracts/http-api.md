# HTTP API Contracts: Tenant Membership, Team Invitations & RBAC (`003-team-rbac`)

Base prefix: `/api/v1`  
Authentication: `HttpOnly` session cookie (`repix_session`) via `SessionAuthGuard`.  
CSRF Protection: Mutating cookie-authenticated endpoints (`POST`, `PATCH`, `DELETE`) require header `X-Repix-Client: web` via `CsrfHeaderGuard`.

---

## Shared Error Codes (`@repix/contracts`)

Extend `AuthErrorCode`:

- `INSUFFICIENT_ROLE` (`403`): Authenticated workspace member lacks required `TenantRole` (or `Admin` attempted `Owner`-level operation).
- `MEMBER_ALREADY_ACTIVE` (`409`): Target email already holds an active membership in the workspace.
- `LAST_WORKSPACE_OWNER` (`409`): Cannot demote or revoke the last active `Owner` of a workspace.
- `MEMBER_NOT_FOUND` (`404`): Target membership ID does not exist as an active member in this workspace.
- `INVITATION_NOT_FOUND` (`404`): Invitation does not exist in this workspace (or token is invalid).
- `INVITATION_EXPIRED_OR_INACTIVE` (`410`): Invitation has expired, already been accepted, or been revoked.
- `INVITATION_EMAIL_MISMATCH` (`403`): Signed-in Google email does not match the invited email address.

---

## 1. Workspace Roster & Member Management (`/api/v1/workspaces/:workspaceId/members`)

Guards: `SessionAuthGuard` + `WorkspaceMembershipGuard` + `WorkspaceRoleGuard`.

### `GET /api/v1/workspaces/:workspaceId/members`

- **Allowed Roles**: `owner`, `admin`, `agent`
- **Response `200 OK`** (`WorkspaceMemberListResponseDto`):

```json
{
  "items": [
    {
      "id": "uuid",
      "userId": "uuid",
      "email": "ahmed@clinic.eg",
      "fullName": "Ahmed Khairy",
      "avatarUrl": "https://lh3.googleusercontent.com/...",
      "role": "owner",
      "joinedAt": "2026-11-01T00:00:00.000Z"
    }
  ]
}
```

### `PATCH /api/v1/workspaces/:workspaceId/members/:memberId`

- **Allowed Roles**: `owner`, `admin` (`CsrfHeaderGuard` enforced)
- **Request Body** (`UpdateWorkspaceMemberRoleInput`):

```json
{
  "role": "admin"
}
```

- **Hierarchy & Safety Rules**:
  - `admin` cannot set `role: "owner"` and cannot modify a member whose current role is `"owner"` → `403 INSUFFICIENT_ROLE`.
  - Demoting an `owner` when `activeOwnerCount === 1` → `409 LAST_WORKSPACE_OWNER`.
- **Response `200 OK`**: Updated `WorkspaceMemberDto`.

### `DELETE /api/v1/workspaces/:workspaceId/members/:memberId`

- **Allowed Roles**: `owner`, `admin` (`CsrfHeaderGuard` enforced)
- **Hierarchy & Safety Rules**:
  - `admin` cannot revoke an `"owner"` member (or themselves if attempting to bypass admin boundaries — self-revocation by non-last-owner or admin revoking agent/admin is checked cleanly: `admin` cannot revoke `owner`) → `403 INSUFFICIENT_ROLE`.
  - Revoking an `owner` when `activeOwnerCount === 1` → `409 LAST_WORKSPACE_OWNER`.
  - Atomically sets `status = 'revoked'` and updates/clears `activeTenantId` on all active sessions of the revoked user pointing at `workspaceId`.
- **Response `204 No Content`**.

---

## 2. Workspace Invitations (`/api/v1/workspaces/:workspaceId/invitations`)

Guards: `SessionAuthGuard` + `WorkspaceMembershipGuard` + `WorkspaceRoleGuard`.

### `GET /api/v1/workspaces/:workspaceId/invitations`

- **Allowed Roles**: `owner`, `admin` (`agent` receives `403 INSUFFICIENT_ROLE`)
- **Response `200 OK`** (`WorkspaceInvitationListResponseDto`): Lists `pending` non-expired invitations for `workspaceId` (never includes raw token or `inviteUrl`).

### `POST /api/v1/workspaces/:workspaceId/invitations`

- **Allowed Roles**: `owner`, `admin` (`CsrfHeaderGuard` enforced)
- **Request Body** (`CreateWorkspaceInvitationInput`):

```json
{
  "email": "sara@clinic.eg",
  "role": "agent"
}
```

- **Rules**:
  - `admin` attempting `role: "owner"` → `403 INSUFFICIENT_ROLE`.
  - Email already active in `workspaceId` → `409 MEMBER_ALREADY_ACTIVE`.
  - Supersedes any prior `pending` invitation for `(workspaceId, email)`.
- **Response `201 Created`** (`CreatedWorkspaceInvitationDto`): Returns invitation metadata **plus** one-time `inviteUrl` (`${WEB_APP_URL}/invitations/accept?token=...`).

### `DELETE /api/v1/workspaces/:workspaceId/invitations/:invitationId`

- **Allowed Roles**: `owner`, `admin` (`admin` cannot revoke an `owner`-role invitation → `403 INSUFFICIENT_ROLE`).
- **Response `204 No Content`**.

---

## 3. Invitee Self-Service Endpoints (`/api/v1/invitations`)

Guards: `SessionAuthGuard` (authenticated active user).

### `GET /api/v1/invitations/mine`

- **Purpose**: Returns all `pending`, non-expired invitations on `active` workspaces where `invitation.email === session.user.email`.
- **Response `200 OK`** (`PendingUserInvitationListResponseDto`):

```json
{
  "items": [
    {
      "id": "uuid",
      "workspaceId": "uuid",
      "workspaceName": "Noor Clinic",
      "workspaceSlug": "noor-clinic",
      "email": "sara@clinic.eg",
      "role": "agent",
      "invitedByName": "Ahmed Khairy",
      "expiresAt": "2026-11-08T00:00:00.000Z"
    }
  ]
}
```

### `POST /api/v1/invitations/accept`

- **Request Body** (`AcceptInvitationByTokenInput`): `{ "token": "<raw-token>" }` (`CsrfHeaderGuard` enforced).
- **Rules**: Verifies `hashOpaqueToken(token)`, active tenant, `status === 'pending'`, `expiresAt > now()`, and `invitation.email === session.user.email`. Marks invitation `accepted`, upserts `TenantMember` (`status = 'active'`, `role = invitation.role`), switches `session.activeTenantId` to `invitation.tenantId`, and returns updated `SessionStateDto` (`200 OK`).

### `POST /api/v1/invitations/:invitationId/accept`

- **Rules**: Accepts a `pending`, non-expired invitation by `invitationId` where `invitation.email === session.user.email`. Returns updated `SessionStateDto` (`200 OK`).

---

## 4. Google OAuth Start Enhancement

### `GET /api/v1/auth/google/start?lang=ar|en&returnTo=/invitations/accept?token=...`

- Optional `returnTo` query parameter: accepted only when a valid relative path (`startsWith('/') && !startsWith('//') && !startsWith('/\\')`). Signed inside `repix_oauth_state` cookie and honoured on successful `GET /api/v1/auth/google/callback` redirect.
