import { Global, Module } from '@nestjs/common';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { WorkspaceRoleGuard } from '../../common/guards/workspace-role.guard.js';
import { SessionsService } from './sessions.service.js';

@Global()
@Module({
  providers: [SessionsService, SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard],
  exports: [SessionsService, SessionAuthGuard, WorkspaceMembershipGuard, WorkspaceRoleGuard],
})
export class SessionsModule {}
