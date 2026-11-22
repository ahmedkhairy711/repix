import { Module } from '@nestjs/common';
import { ActionCatalogModule } from '../action-catalog/action-catalog.module.js';
import { ActionExecutorModule } from '../action-executor/action-executor.module.js';
import { AiModule } from '../ai/ai.module.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { PolicyEngineModule } from '../policy-engine/policy-engine.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { AssistantThreadsService } from './assistant-threads.service.js';
import { CopilotIdentityService } from './copilot-identity.service.js';
import { CopilotOrchestratorService } from './copilot-orchestrator.service.js';
import { CopilotPortalService } from './copilot-portal.service.js';
import { CopilotController } from './copilot.controller.js';
import { WorkspaceCopilotPortalController } from './workspace-copilot-portal.controller.js';
import { WorkspaceKnowledgeChatService } from './workspace-knowledge-chat.service.js';

@Module({
  imports: [
    AiModule,
    ActionCatalogModule,
    ActionExecutorModule,
    PolicyEngineModule,
    KnowledgeModule,
    TenantsModule,
    MembershipsModule,
  ],
  controllers: [CopilotController, WorkspaceCopilotPortalController],
  providers: [
    AssistantThreadsService,
    CopilotIdentityService,
    CopilotOrchestratorService,
    CopilotPortalService,
    WorkspaceKnowledgeChatService,
  ],
  exports: [CopilotOrchestratorService],
})
export class CopilotModule {}
