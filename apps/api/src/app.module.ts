import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { CsrfHeaderGuard } from './common/guards/csrf-header.guard.js';
import { createPinoLoggerParams } from './common/logging/pino-config.js';
import { PrismaModule } from './common/prisma/prisma.module.js';
import { NodeEnv, validateEnv } from './config/env.validation.js';
import type { Env } from './config/env.validation.js';
import { ActionCatalogModule } from './modules/action-catalog/action-catalog.module.js';
import { ActionExecutorModule } from './modules/action-executor/action-executor.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AiModule } from './modules/ai/ai.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { SessionsModule } from './modules/auth/sessions.module.js';
import { BusinessesModule } from './modules/businesses/businesses.module.js';
import { ChannelsModule } from './modules/channels/channels.module.js';
import { CopilotModule } from './modules/copilot/copilot.module.js';
import { KnowledgeModule } from './modules/knowledge/knowledge.module.js';
import { LeadsModule } from './modules/leads/leads.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MembershipsModule } from './modules/memberships/memberships.module.js';
import { PlatformAdminModule } from './modules/platform-admin/platform-admin.module.js';
import { PolicyEngineModule } from './modules/policy-engine/policy-engine.module.js';
import { TenantsModule } from './modules/tenants/tenants.module.js';
import { WebhookEventsModule } from './modules/webhook-events/webhook-events.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<Env, true>) => {
        const nodeEnv = configService.get('NODE_ENV', { infer: true });
        return createPinoLoggerParams({
          level: nodeEnv === NodeEnv.Test ? 'silent' : 'info',
        });
      },
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 120,
      },
    ]),
    PrismaModule,
    AuditModule,
    SessionsModule,
    HealthModule,
    MembershipsModule,
    TenantsModule,
    PlatformAdminModule,
    BusinessesModule,
    ChannelsModule,
    WebhookEventsModule,
    LeadsModule,
    KnowledgeModule,
    AiModule,
    ActionExecutorModule,
    ActionCatalogModule,
    PolicyEngineModule,
    CopilotModule,
    AuthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: CsrfHeaderGuard,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
