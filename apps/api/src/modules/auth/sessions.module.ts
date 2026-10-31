import { Global, Module } from '@nestjs/common';
import { SessionAuthGuard } from '../../common/guards/session-auth.guard.js';
import { WorkspaceMembershipGuard } from '../../common/guards/workspace-membership.guard.js';
import { SessionsService } from './sessions.service.js';

@Global()
@Module({
  providers: [SessionsService, SessionAuthGuard, WorkspaceMembershipGuard],
  exports: [SessionsService, SessionAuthGuard, WorkspaceMembershipGuard],
})
export class SessionsModule {}
