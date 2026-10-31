import { Module } from '@nestjs/common';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsService } from './tenants.service.js';
import { WorkspacesController } from './workspaces.controller.js';

@Module({
  imports: [MembershipsModule],
  controllers: [WorkspacesController],
  providers: [TenantsService],
  exports: [TenantsService],
})
export class TenantsModule {}
