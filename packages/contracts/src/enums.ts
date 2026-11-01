/**
 * Domain enums shared by API and Web.
 *
 * Values mirror the MVP scope in docs/product/execution-plan.md (§3, §4).
 * They are provisional until confirmed by the corresponding feature spec
 * (specs/NNN-*); change them through a spec, not ad hoc. Confirmed enums move
 * to their feature's contract file, such as `channels.ts` and `inbox.ts`.
 */

/** Roles inside a tenant workspace (F02 — Tenant Membership & RBAC). */
export const TenantRole = {
  Owner: 'owner',
  Admin: 'admin',
  Agent: 'agent',
} as const;
export type TenantRole = (typeof TenantRole)[keyof typeof TenantRole];
