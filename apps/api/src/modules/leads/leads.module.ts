import { Module } from '@nestjs/common';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { LeadsController } from './leads.controller.js';
import { LeadsService } from './leads.service.js';

@Module({
  imports: [ConversationsModule, TenantsModule, MembershipsModule],
  controllers: [LeadsController],
  providers: [LeadsService],
})
export class LeadsModule {}
