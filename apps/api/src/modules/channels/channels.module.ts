import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { CHANNEL_PROVIDERS, ChannelProviderRegistry } from './channel-provider.registry.js';
import { ChannelsController } from './channels.controller.js';
import { ChannelsService } from './channels.service.js';
import type { ChannelProvider } from './contracts/channel-provider.js';
import { MessengerProvider } from './providers/messenger/messenger.provider.js';
import { WhatsAppProvider } from './providers/whatsapp/whatsapp.provider.js';

/** Providers whose settings are present. Unregistered providers answer webhooks with 404. */
function createChannelProviders(config: ConfigService<Env, true>): readonly ChannelProvider[] {
  const appSecret = config.get('META_APP_SECRET', { infer: true });
  const verifyToken = config.get('META_WEBHOOK_VERIFY_TOKEN', { infer: true });
  if (!appSecret || !verifyToken) {
    return [];
  }
  const metaConfig = {
    appSecret,
    verifyToken,
    graphApiVersion: config.get('META_GRAPH_API_VERSION', { infer: true }),
  };
  return [new WhatsAppProvider(metaConfig), new MessengerProvider(metaConfig)];
}

@Module({
  imports: [TenantsModule, MembershipsModule],
  controllers: [ChannelsController],
  providers: [
    { provide: CHANNEL_PROVIDERS, useFactory: createChannelProviders, inject: [ConfigService] },
    ChannelProviderRegistry,
    ChannelsService,
  ],
  exports: [ChannelsService, ChannelProviderRegistry],
})
export class ChannelsModule {}
