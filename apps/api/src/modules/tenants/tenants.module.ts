import { Module } from '@nestjs/common';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantEntitlementsService } from './tenant-entitlements.service.js';
import { TenantsService } from './tenants.service.js';
import { WorkspacesController } from './workspaces.controller.js';

@Module({
  imports: [MembershipsModule],
  controllers: [WorkspacesController],
  providers: [TenantsService, TenantEntitlementsService],
  exports: [TenantsService, TenantEntitlementsService],
})
export class TenantsModule {}
