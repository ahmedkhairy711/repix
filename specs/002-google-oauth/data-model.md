# Phase 1 Data Model: Google Sign-In Authentication & Workspace Onboarding

**Feature**: `002-google-oauth`
**Database**: PostgreSQL 17 via Prisma `7.10.1` (`apps/api/prisma/schema.prisma`)

## 1. Enum Additions

### `OAuthProvider` (`oauth_provider`)

- `google`

## 2. Updated & New Models

### `User` (`users`) — Additive Update

| Field               | Type            | Constraints & Defaults                      | Notes                                                       |
| :------------------ | :-------------- | :------------------------------------------ | :---------------------------------------------------------- |
| `id`                | `String` (UUID) | `@id @default(uuid()) @db.Uuid`             | Primary key                                                 |
| `email`             | `String`        | `@unique @db.VarChar(320)`                  | Normalized lowercase trimmed email                          |
| `passwordHash`      | `String?`       | `@map("password_hash") @db.VarChar(255)`    | **Changed from required to nullable** for Google-only users |
| `fullName`          | `String`        | `@map("full_name") @db.VarChar(120)`        | Populated from Google profile name (fallback: email prefix) |
| `avatarUrl`         | `String?`       | `@map("avatar_url") @db.VarChar(2048)`      | **New**: Google profile picture URL (optional)              |
| `emailVerifiedAt`   | `DateTime?`     | `@map("email_verified_at") @db.Timestamptz` | **New**: Timestamp recorded when Google verifies email      |
| `preferredLanguage` | `LanguageCode`  | `@default(ar)`                              | Initialized from `lang` parameter on `/auth/google/start`   |
| `status`            | `UserStatus`    | `@default(active)`                          | `disabled` users cannot authenticate via Google             |
| `createdAt`         | `DateTime`      | `@default(now()) @db.Timestamptz`           | Creation timestamp                                          |
| `updatedAt`         | `DateTime`      | `@updatedAt @db.Timestamptz`                | Update timestamp                                            |

### `OAuthAccount` (`oauth_accounts`) — New Table

| Field               | Type            | Constraints & Defaults                         | Notes                                         |
| :------------------ | :-------------- | :--------------------------------------------- | :-------------------------------------------- |
| `id`                | `String` (UUID) | `@id @default(uuid()) @db.Uuid`                | Primary key                                   |
| `userId`            | `String` (UUID) | `@map("user_id") @db.Uuid`                     | FK → `users.id` (`onDelete: Cascade`)         |
| `provider`          | `OAuthProvider` | `NOT NULL`                                     | `google`                                      |
| `providerAccountId` | `String`        | `@map("provider_account_id") @db.VarChar(255)` | Immutable Google `sub` claim                  |
| `email`             | `String`        | `@db.VarChar(320)`                             | Provider-asserted normalized email at sign-in |
| `createdAt`         | `DateTime`      | `@default(now()) @db.Timestamptz`              | Link creation timestamp                       |
| `updatedAt`         | `DateTime`      | `@updatedAt @db.Timestamptz`                   | Last verified sign-in update                  |

**Indexes & Uniqueness on `oauth_accounts`**:

- `@@unique([provider, providerAccountId])` — Guarantees a Google `sub` maps to at most one Repix `User`.
- `@@unique([userId, provider])` — Guarantees a Repix `User` links at most one Google identity.
- `@@index([userId])` — Fast lookup by user.

## 3. Unchanged Multi-Tenant & Security Tables

- `Tenant` (`tenants`): Isolated workspace root (`id`, `name`, `slug`, `defaultLanguage`, `timezone`, `status`).
- `TenantMember` (`tenant_members`): Scopes user access and role (`owner`, `admin`, `agent`) per `tenant_id`.
- `Session` (`sessions`): Server-revocable SHA-256 token-hash session with nullable `activeTenantId`.
- `AuditLog` (`audit_logs`): Records `auth.google_register`, `auth.google_login`, `auth.google_callback_rejected`, `auth.logout`, `workspace.created`, `workspace.switched`, and `workspace.switch_denied`.

## 4. State Transitions (Google Identity Resolution)

1. **`OAuthAccount` found for `('google', sub)`**:
   - Load associated `User`.
   - If `user.status !== 'active'` → reject (`account_disabled`).
   - Refresh `fullName` (if blank), `avatarUrl`, `emailVerifiedAt` (if null), and `oauthAccount.email`.
2. **No `OAuthAccount` found, `User` found by `email` (requires `emailVerified === true`)**:
   - If `user.status !== 'active'` → reject (`account_disabled`).
   - Create `OAuthAccount` linking `user.id` ↔ `('google', sub)` and set `emailVerifiedAt = now()` inside a transaction.
3. **No `OAuthAccount` and no `User` found**:
   - Create `User` (`passwordHash: null`, `emailVerifiedAt: now()`, `preferredLanguage`) + `OAuthAccount` atomically.
