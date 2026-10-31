# Phase 1 Data Model: Authentication & Workspace (`001-auth-workspace`)

All table and column names use `snake_case` in PostgreSQL via Prisma `@map` / `@@map`. Primary keys use UUIDs.

## Entity Relationship Overview

```mermaid
erDiagram
  users ||--o{ tenant_members : "belongs to"
  tenants ||--o{ tenant_members : "has members"
  users ||--o{ sessions : "authenticates"
  tenants ||--o{ sessions : "active workspace"
  users ||--o{ password_reset_tokens : "recovers password"
  tenants ||--o{ audit_logs : "scoped audit (nullable pre-tenant)"
  users ||--o{ audit_logs : "actor (nullable anonymous)"
```

---

## 1. `users` (`User`)

Represents an individual person who can authenticate into Repix.

| Field               | Column               | Type                                      | Constraints / Defaults         | Notes                                             |
| :------------------ | :------------------- | :---------------------------------------- | :----------------------------- | :------------------------------------------------ |
| `id`                | `id`                 | `UUID`                                    | PK, `@default(uuid())`         | Stable user identifier                            |
| `email`             | `email`              | `VARCHAR(255)`                            | `UNIQUE`, `NOT NULL`           | Trimmed + lowercased before write (`FR-001`)      |
| `fullName`          | `full_name`          | `VARCHAR(120)`                            | `NOT NULL`                     | Trimmed, 2–120 chars                              |
| `passwordHash`      | `password_hash`      | `VARCHAR(255)`                            | `NOT NULL`                     | `scrypt` Modular Crypt string; never serialized   |
| `preferredLanguage` | `preferred_language` | `LanguageCode` (`ar` \| `en`)             | `NOT NULL`, `@default(ar)`     | Synced with UI locale                             |
| `status`            | `status`             | `AccountStatus` (`active` \| `suspended`) | `NOT NULL`, `@default(active)` | `suspended` blocks session validation immediately |
| `lastSignedInAt`    | `last_signed_in_at`  | `TIMESTAMPTZ`                             | Nullable                       | Updated on successful sign-in                     |
| `createdAt`         | `created_at`         | `TIMESTAMPTZ`                             | `NOT NULL`, `@default(now())`  |                                                   |
| `updatedAt`         | `updated_at`         | `TIMESTAMPTZ`                             | `NOT NULL`, `@updatedAt`       |                                                   |

---

## 2. `tenants` (`Tenant`)

Primary multi-tenant workspace boundary representing one business on Repix.

| Field             | Column             | Type                                        | Constraints / Defaults                 | Notes                                                                     |
| :---------------- | :----------------- | :------------------------------------------ | :------------------------------------- | :------------------------------------------------------------------------ |
| `id`              | `id`               | `UUID`                                      | PK, `@default(uuid())`                 | Authoritative `tenant_id` referenced by all tenant-owned tables           |
| `name`            | `name`             | `VARCHAR(120)`                              | `NOT NULL`                             | Business/workspace display name (2–120 chars)                             |
| `slug`            | `slug`             | `VARCHAR(63)`                               | `UNIQUE`, `NOT NULL`                   | Lowercase `[a-z0-9-]+`; auto-suggested or supplied on creation (`FR-009`) |
| `defaultLanguage` | `default_language` | `LanguageCode` (`ar` \| `en`)               | `NOT NULL`, `@default(ar)`             | Workspace default language                                                |
| `timezone`        | `timezone`         | `VARCHAR(64)`                               | `NOT NULL`, `@default("Africa/Cairo")` | Valid IANA timezone (`FR-009`)                                            |
| `status`          | `status`           | `WorkspaceStatus` (`active` \| `suspended`) | `NOT NULL`, `@default(active)`         | `suspended` blocks member access                                          |
| `createdAt`       | `created_at`       | `TIMESTAMPTZ`                               | `NOT NULL`, `@default(now())`          |                                                                           |
| `updatedAt`       | `updated_at`       | `TIMESTAMPTZ`                               | `NOT NULL`, `@updatedAt`               |                                                                           |

---

## 3. `tenant_members` (`TenantMember`)

Authoritative join linking a `User` to a `Tenant` with a role. Tenant-scoped (`tenant_id`).

| Field       | Column       | Type                                         | Constraints / Defaults                              | Notes                                          |
| :---------- | :----------- | :------------------------------------------- | :-------------------------------------------------- | :--------------------------------------------- |
| `id`        | `id`         | `UUID`                                       | PK, `@default(uuid())`                              |                                                |
| `tenantId`  | `tenant_id`  | `UUID`                                       | FK → `tenants.id` (`ON DELETE CASCADE`), `NOT NULL` | Mandatory tenant scope                         |
| `userId`    | `user_id`    | `UUID`                                       | FK → `users.id` (`ON DELETE CASCADE`), `NOT NULL`   |                                                |
| `role`      | `role`       | `TenantRole` (`owner` \| `admin` \| `agent`) | `NOT NULL`                                          | Creator assigned `owner` atomically (`FR-009`) |
| `status`    | `status`     | `MembershipStatus` (`active` \| `revoked`)   | `NOT NULL`, `@default(active)`                      | `revoked` immediately blocks workspace access  |
| `createdAt` | `created_at` | `TIMESTAMPTZ`                                | `NOT NULL`, `@default(now())`                       |                                                |
| `updatedAt` | `updated_at` | `TIMESTAMPTZ`                                | `NOT NULL`, `@updatedAt`                            |                                                |

**Indexes & Constraints**:

- `@@unique([tenantId, userId])` — prevents duplicate memberships per tenant.
- `@@index([tenantId, status])` — fast tenant member lookups.
- `@@index([userId, status])` — fast user workspace-switcher lookups (`FR-011`).

---

## 4. `sessions` (`Session`)

Server-side authenticated browser session (`FR-003`, `FR-006`, `FR-007`).

| Field            | Column             | Type           | Constraints / Defaults                            | Notes                                                    |
| :--------------- | :----------------- | :------------- | :------------------------------------------------ | :------------------------------------------------------- |
| `id`             | `id`               | `UUID`         | PK, `@default(uuid())`                            |                                                          |
| `userId`         | `user_id`          | `UUID`         | FK → `users.id` (`ON DELETE CASCADE`), `NOT NULL` |                                                          |
| `activeTenantId` | `active_tenant_id` | `UUID`         | Nullable FK → `tenants.id` (`ON DELETE SET NULL`) | Verified against active `tenant_members` on use          |
| `tokenHash`      | `token_hash`       | `CHAR(64)`     | `UNIQUE`, `NOT NULL`                              | Hex SHA-256 of raw session token; raw token never stored |
| `ipAddress`      | `ip_address`       | `VARCHAR(64)`  | Nullable                                          | Client IP at creation                                    |
| `userAgent`      | `user_agent`       | `VARCHAR(512)` | Nullable                                          | Truncated user-agent                                     |
| `expiresAt`      | `expires_at`       | `TIMESTAMPTZ`  | `NOT NULL`                                        | Default 30 days from creation                            |
| `revokedAt`      | `revoked_at`       | `TIMESTAMPTZ`  | Nullable                                          | Set on sign-out or password reset                        |
| `lastSeenAt`     | `last_seen_at`     | `TIMESTAMPTZ`  | `NOT NULL`, `@default(now())`                     |                                                          |
| `createdAt`      | `created_at`       | `TIMESTAMPTZ`  | `NOT NULL`, `@default(now())`                     |                                                          |

**Indexes**:

- `@@index([userId, revokedAt])` — fast bulk revocation on password reset (`FR-007`).
- `@@index([expiresAt])` — cleanup queries.

**Lifecycle State Transitions**:

- `Active`: `revokedAt IS NULL AND expiresAt > now()`
- `Revoked`: `revokedAt IS NOT NULL` (irreversible; set by `POST /auth/logout` or `POST /auth/reset-password`)
- `Expired`: `expiresAt <= now()` (irreversible)

---

## 5. `password_reset_tokens` (`PasswordResetToken`)

Single-use, 60-minute password recovery token (`FR-007`).

| Field        | Column        | Type          | Constraints / Defaults                            | Notes                                   |
| :----------- | :------------ | :------------ | :------------------------------------------------ | :-------------------------------------- |
| `id`         | `id`          | `UUID`        | PK, `@default(uuid())`                            |                                         |
| `userId`     | `user_id`     | `UUID`        | FK → `users.id` (`ON DELETE CASCADE`), `NOT NULL` |                                         |
| `tokenHash`  | `token_hash`  | `CHAR(64)`    | `UNIQUE`, `NOT NULL`                              | Hex SHA-256 of raw recovery token       |
| `expiresAt`  | `expires_at`  | `TIMESTAMPTZ` | `NOT NULL`                                        | `createdAt + 60 minutes`                |
| `consumedAt` | `consumed_at` | `TIMESTAMPTZ` | Nullable                                          | Set atomically when password is changed |
| `createdAt`  | `created_at`  | `TIMESTAMPTZ` | `NOT NULL`, `@default(now())`                     |                                         |

**Indexes**:

- `@@index([userId, consumedAt])`

---

## 6. `audit_logs` (`AuditLog`)

Immutable security and workspace audit trail (`FR-012`, Constitution Principle I & X).

| Field         | Column          | Type                                                | Constraints / Defaults                            | Notes                                                                                                                                                                                                                          |
| :------------ | :-------------- | :-------------------------------------------------- | :------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`          | `id`            | `UUID`                                              | PK, `@default(uuid())`                            |                                                                                                                                                                                                                                |
| `tenantId`    | `tenant_id`     | `UUID`                                              | Nullable FK → `tenants.id` (`ON DELETE SET NULL`) | Populated on all workspace events; `NULL` only for pre-workspace auth events                                                                                                                                                   |
| `actorUserId` | `actor_user_id` | `UUID`                                              | Nullable FK → `users.id` (`ON DELETE SET NULL`)   | `NULL` when unauthenticated sign-in fails for unknown email                                                                                                                                                                    |
| `action`      | `action`        | `VARCHAR(80)`                                       | `NOT NULL`                                        | e.g. `auth.registered`, `auth.login_succeeded`, `auth.login_failed`, `auth.logged_out`, `auth.password_reset_requested`, `auth.password_reset_completed`, `workspace.created`, `workspace.switched`, `workspace.access_denied` |
| `outcome`     | `outcome`       | `AuditOutcome` (`success` \| `denied` \| `failure`) | `NOT NULL`                                        |                                                                                                                                                                                                                                |
| `targetType`  | `target_type`   | `VARCHAR(64)`                                       | Nullable                                          | e.g. `user`, `workspace`, `session`                                                                                                                                                                                            |
| `targetId`    | `target_id`     | `VARCHAR(64)`                                       | Nullable                                          |                                                                                                                                                                                                                                |
| `requestId`   | `request_id`    | `VARCHAR(64)`                                       | Nullable                                          | Correlates with Pino HTTP log                                                                                                                                                                                                  |
| `metadata`    | `metadata`      | `JSONB`                                             | Nullable                                          | Strictly non-secret context (never passwords/tokens)                                                                                                                                                                           |
| `createdAt`   | `created_at`    | `TIMESTAMPTZ`                                       | `NOT NULL`, `@default(now())`                     |                                                                                                                                                                                                                                |

**Indexes**:

- `@@index([tenantId, createdAt])`
- `@@index([actorUserId, createdAt])`
- `@@index([action, createdAt])`
