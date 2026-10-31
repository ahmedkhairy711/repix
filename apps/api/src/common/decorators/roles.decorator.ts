import { SetMetadata } from '@nestjs/common';
import type { TenantRole } from '@repix/contracts';

export const ROLES_KEY = 'repix:roles';

/**
 * Require the caller's verified active workspace membership role (`owner`, `admin`, `agent`)
 * to match at least one of the specified roles. Evaluated by `WorkspaceRoleGuard`.
 */
export const Roles = (...roles: TenantRole[]) => SetMetadata(ROLES_KEY, roles);
