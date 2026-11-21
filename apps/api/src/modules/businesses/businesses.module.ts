import { Module } from '@nestjs/common';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { BusinessesController } from './businesses.controller.js';
import { BusinessesService } from './businesses.service.js';
import { WorkspaceAnalyticsService } from './workspace-analytics.service.js';

@Module({
  imports: [TenantsModule, MembershipsModule, KnowledgeModule],
  controllers: [BusinessesController],
  providers: [BusinessesService, WorkspaceAnalyticsService],
})
export class BusinessesModule {}
