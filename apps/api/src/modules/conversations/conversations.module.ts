import { Module } from '@nestjs/common';
import { ChannelsModule } from '../channels/channels.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { ConversationIngestionService } from './conversation-ingestion.service.js';
import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';
import { OutboundMessageQueue } from './outbound-message.queue.js';
import { OutboundMessageWorker } from './outbound-message.worker.js';
import { OutboundMessagesService } from './outbound-messages.service.js';

@Module({
  imports: [ChannelsModule, TenantsModule, MembershipsModule],
  controllers: [ConversationsController],
  providers: [
    ConversationIngestionService,
    ConversationsService,
    OutboundMessageQueue,
    OutboundMessagesService,
    OutboundMessageWorker,
  ],
  exports: [ConversationIngestionService, ConversationsService],
})
export class ConversationsModule {}
