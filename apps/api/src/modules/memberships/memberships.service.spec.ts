import { TenantRole } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import { canRoleManageTargetRole, normalizeInvitationEmail } from './memberships.service.js';

describe('MembershipsService role hierarchy & normalization helpers', () => {
  it('normalizes invitation emails consistently', () => {
    expect(normalizeInvitationEmail('  Sara.Reception@Clinic.EG ')).toBe(
      'sara.reception@clinic.eg',
    );
  });

  it('enforces Owner > Admin > Agent management boundaries', () => {
    // Owner can manage all three roles
    expect(canRoleManageTargetRole(TenantRole.Owner, TenantRole.Owner)).toBe(true);
    expect(canRoleManageTargetRole(TenantRole.Owner, TenantRole.Admin)).toBe(true);
    expect(canRoleManageTargetRole(TenantRole.Owner, TenantRole.Agent)).toBe(true);

    // Admin can manage Admin & Agent, NEVER Owner
    expect(canRoleManageTargetRole(TenantRole.Admin, TenantRole.Owner)).toBe(false);
    expect(canRoleManageTargetRole(TenantRole.Admin, TenantRole.Admin)).toBe(true);
    expect(canRoleManageTargetRole(TenantRole.Admin, TenantRole.Agent)).toBe(true);

    // Agent cannot manage any role
    expect(canRoleManageTargetRole(TenantRole.Agent, TenantRole.Owner)).toBe(false);
    expect(canRoleManageTargetRole(TenantRole.Agent, TenantRole.Admin)).toBe(false);
    expect(canRoleManageTargetRole(TenantRole.Agent, TenantRole.Agent)).toBe(false);
  });
});
