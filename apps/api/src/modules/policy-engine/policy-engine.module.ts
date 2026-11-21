import { Module } from '@nestjs/common';
import { ApprovalsService } from './approvals.service.js';
import { PolicyApprovalsController } from './policy-approvals.controller.js';
import { PolicyRulesService } from './policy-rules.service.js';

@Module({
  controllers: [PolicyApprovalsController],
  providers: [PolicyRulesService, ApprovalsService],
  exports: [PolicyRulesService, ApprovalsService],
})
export class PolicyEngineModule {}
