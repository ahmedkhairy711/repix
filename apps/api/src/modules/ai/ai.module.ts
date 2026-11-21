import { Module } from '@nestjs/common';
import { AiConfigService } from './ai-config.service.js';
import { AiExecutionService } from './ai-execution.service.js';
import { AI_PROVIDER_FACTORY } from './ai-provider.port.js';
import { AiSettingsController } from './ai-settings.controller.js';
import { AiUsageService } from './ai-usage.service.js';
import { AiProviderFactory } from './providers/ai-provider.factory.js';

@Module({
  controllers: [AiSettingsController],
  providers: [
    {
      provide: AI_PROVIDER_FACTORY,
      useClass: AiProviderFactory,
    },
    AiConfigService,
    AiUsageService,
    AiExecutionService,
  ],
  exports: [AiExecutionService, AiConfigService, AiUsageService],
})
export class AiModule {}
