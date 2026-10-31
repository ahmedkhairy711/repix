# Phase 1 Data Model: Tenant Membership, Team Invitations & RBAC (`003-team-rbac`)

## 1. Additive Database Schema (`apps/api/prisma/schema.prisma`)

### New Enum: `InvitationStatus` (`@@map("invitation_status")`)

| Value      | Meaning                                                                 |
| :--------- | :---------------------------------------------------------------------- |
| `pending`  | Active invitation awaiting acceptance (valid while `expiresAt > now()`) |
| `accepted` | Single-use invitation redeemed by matching verified Google user         |
| `revoked`  | Cancelled by `owner`/`admin` or superseded by a newer invitation        |

### New Model: `WorkspaceInvitation` (`@@map("workspace_invitations")`)

| Field              | Prisma / PostgreSQL Type                                         | Nullable | Constraints & Notes                                                 |
| :----------------- | :--------------------------------------------------------------- | :------- | :------------------------------------------------------------------ |
| `id`               | `String @id @default(uuid()) @db.Uuid`                           | No       | Primary key                                                         |
| `tenantId`         | `String @map("tenant_id") @db.Uuid`                              | No       | FK → `tenants.id` (`onDelete: Cascade`) — mandatory tenant scope    |
| `email`            | `String @db.VarChar(255)`                                        | No       | Normalized `trim().toLowerCase()` invitee Google email              |
| `role`             | `TenantRole`                                                     | No       | `owner`, `admin`, or `agent`                                        |
| `tokenHash`        | `String @unique @map("token_hash") @db.Char(64)`                 | No       | SHA-256 hex digest of 32-byte random token (raw token never stored) |
| `status`           | `InvitationStatus @default(pending)`                             | No       | Lifecycle state (`pending`, `accepted`, `revoked`)                  |
| `invitedByUserId`  | `String @map("invited_by_user_id") @db.Uuid`                     | No       | FK → `users.id` (`onDelete: Cascade`)                               |
| `acceptedByUserId` | `String? @map("accepted_by_user_id") @db.Uuid`                   | Yes      | FK → `users.id` (`onDelete: SetNull`)                               |
| `expiresAt`        | `DateTime @map("expires_at") @db.Timestamptz(6)`                 | No       | Defaults to `createdAt + 7 days` (`168h`)                           |
| `acceptedAt`       | `DateTime? @map("accepted_at") @db.Timestamptz(6)`               | Yes      | Populated atomically on acceptance                                  |
| `revokedAt`        | `DateTime? @map("revoked_at") @db.Timestamptz(6)`                | Yes      | Populated on manual revocation or superseding re-invite             |
| `createdAt`        | `DateTime @default(now()) @map("created_at") @db.Timestamptz(6)` | No       | Creation timestamp                                                  |
| `updatedAt`        | `DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)`      | No       | Auto-updated timestamp                                              |

**Indexes**:

- `@unique` on `tokenHash`
- `@@index([tenantId, status, expiresAt])` — fast tenant-scoped pending invitation queries
- `@@index([email, status, expiresAt])` — fast lookup of pending invitations for a signed-in user's verified email

---

## 2. Existing Entities Reused

- **`TenantMember` (`tenant_members`)**:
  - `@@unique([tenantId, userId])`, `role: TenantRole`, `status: MembershipStatus` (`active` | `revoked`).
  - When a previously `revoked` member accepts a new valid invitation, `TenantMember` is updated (`status = 'active'`, `role = invitation.role`) inside the acceptance transaction.
- **`Session` (`sessions`)**:
  - On member revocation, all active (`revokedAt: null`) sessions for `targetUserId` with `activeTenantId = workspaceId` are atomically updated to the user's earliest remaining active workspace ID (or `null`).
- **`AuditLog` (`audit_logs`)**:
  - Extended `AuditAction` constants:
    - `workspace.role_denied` (`outcome: 'denied'`)
    - `member.invited` (`outcome: 'success'`)
    - `member.invitation_revoked` (`outcome: 'success'`)
    - `member.invitation_accepted` (`outcome: 'success'`)
    - `member.invitation_rejected` (`outcome: 'denied'`)
    - `member.role_updated` (`outcome: 'success'`)
    - `member.revoked` (`outcome: 'success'`)

---

## 3. State Transitions & Domain Invariants

```mermaid
stateDiagram-v2
  [*] --> pending : Invite created (7d TTL)
  pending --> accepted : Matching verified user accepts before expiresAt
  pending --> revoked : Owner/Admin revokes OR superseded by re-invite
  accepted --> [*]
  revoked --> [*]
```

1. **Last-Owner Invariant**: Every active `Tenant` MUST have `COUNT(tenant_members WHERE tenant_id = T AND status = 'active' AND role = 'owner') >= 1`. Any role update or revocation that would drop this count to `0` fails inside the transaction with `409 LAST_WORKSPACE_OWNER`.
2. **Role Hierarchy Invariant**:
   - `admin` callers cannot create/revoke `owner` invitations and cannot change the role of, promote to, or revoke an `owner` member (`403 INSUFFICIENT_ROLE`).
   - `agent` callers have read-only roster access (`403 INSUFFICIENT_ROLE` on all mutations and invitation lists).
3. **Email Match Invariant**: Invitation acceptance requires `normalizeEmail(session.user.email) === invitation.email` (`403 INVITATION_EMAIL_MISMATCH`).
