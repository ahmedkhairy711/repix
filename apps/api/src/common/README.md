# `src/common/` — Cross-Cutting Infrastructure

Place **domain-agnostic** NestJS building blocks here as they are introduced by approved feature specs:

- `decorators/` — `@CurrentUser()`, `@CurrentTenant()`, `@Roles()`
- `guards/` — `AuthGuard`, `TenantMembershipGuard`, `RolesGuard`, `PlatformAdminGuard`
- `filters/` — Global HTTP exception filter mapping errors to `@repix/contracts` `ApiErrorBody`
- `interceptors/` — Request correlation ID, structured Pino request logging
- `crypto/` — Envelope/AEAD encryption helpers for channel credentials (key outside DB)
- `prisma/` — Shared `PrismaModule` / `PrismaService` lifecycle hooks
- `policies/` — Pure input-format validators shared by modules (phone numbers, weekly hours)

Do **not** place business rules (AI policies, lead status rules, Meta payload parsers) in `common/`.
