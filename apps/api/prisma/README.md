# Prisma Database Layer (`apps/api/prisma`)

`schema.prisma` and initial migrations are introduced in **Feature `001` (Authentication & Workspace)** after data-model review (Execution Plan v2 §7.3).

## Mandatory Schema Rules

1. **Tenant Isolation:** Every tenant-owned model MUST define `tenantId String @map("tenant_id")` with an explicit `@@index([tenantId, ...])` and composite unique constraints scoped by `tenantId` (e.g. `@@unique([tenantId, channelId, externalContactId])`).
2. **Naming:** `PascalCase` model names, `camelCase` Prisma fields mapped to `snake_case` SQL columns (`@map(...)`) and plural `snake_case` table names (`@@map("tenant_members")`).
3. **Secrets:** Never store plaintext channel tokens or webhook secrets — store ciphertext + key version in `channel_credentials`.
4. **Safe Migrations:** Validate migrations in CI; never run destructive migrations in production without a verified backup and rollback plan.
