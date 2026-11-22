import { Module } from '@nestjs/common';
import { ActionExecutorModule } from '../action-executor/action-executor.module.js';
import { AiModule } from '../ai/ai.module.js';
import { ActionCatalogController } from './action-catalog.controller.js';
import { ActionDefinitionsService } from './action-definitions.service.js';
import { ActionDiscoveryService } from './action-discovery.service.js';
import { ExternalSystemsService } from './external-systems.service.js';

@Module({
  imports: [ActionExecutorModule, AiModule],
  controllers: [ActionCatalogController],
  providers: [ExternalSystemsService, ActionDefinitionsService, ActionDiscoveryService],
  exports: [ExternalSystemsService, ActionDefinitionsService, ActionDiscoveryService],
})
export class ActionCatalogModule {}
