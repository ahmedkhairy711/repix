import { Module } from '@nestjs/common';
import { MailModule } from '../../common/mail/mail.module.js';
import { InvitationsController } from './invitations.controller.js';
import { MembershipsService } from './memberships.service.js';
import { WorkspaceMembersController } from './workspace-members.controller.js';

@Module({
  imports: [MailModule],
  controllers: [WorkspaceMembersController, InvitationsController],
  providers: [MembershipsService],
  exports: [MembershipsService],
})
export class MembershipsModule {}
