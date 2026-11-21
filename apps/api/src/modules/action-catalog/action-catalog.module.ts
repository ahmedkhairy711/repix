import { Module } from '@nestjs/common';
import { ActionExecutorModule } from '../action-executor/action-executor.module.js';
import { ActionCatalogController } from './action-catalog.controller.js';
import { ActionDefinitionsService } from './action-definitions.service.js';
import { ExternalSystemsService } from './external-systems.service.js';

@Module({
  imports: [ActionExecutorModule],
  controllers: [ActionCatalogController],
  providers: [ExternalSystemsService, ActionDefinitionsService],
  exports: [ExternalSystemsService, ActionDefinitionsService],
})
export class ActionCatalogModule {}
