import { Module } from '@nestjs/common';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { KnowledgeDemoSeederService } from './knowledge-demo-seeder.service.js';
import { KnowledgeSearchService } from './knowledge-search.service.js';
import { KnowledgeController } from './knowledge.controller.js';
import { KnowledgeService } from './knowledge.service.js';

@Module({
  imports: [TenantsModule, MembershipsModule],
  controllers: [KnowledgeController],
  providers: [KnowledgeService, KnowledgeSearchService, KnowledgeDemoSeederService],
  exports: [KnowledgeService, KnowledgeSearchService],
})
export class KnowledgeModule {}
