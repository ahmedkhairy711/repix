import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module.js';
import { ChannelsModule } from '../channels/channels.module.js';
import { KnowledgeModule } from '../knowledge/knowledge.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { ConversationIngestionService } from './conversation-ingestion.service.js';
import { ConversationsController } from './conversations.controller.js';
import { ConversationsService } from './conversations.service.js';
import { InboxAiAutoReplyService } from './inbox-ai-auto-reply.service.js';
import { InboxAiReplyQueue } from './inbox-ai-reply.queue.js';
import { InboxAiReplyWorker } from './inbox-ai-reply.worker.js';
import { InboxAiService } from './inbox-ai.service.js';
import { InboxEventsService } from './inbox-events.service.js';
import { OutboundMessageQueue } from './outbound-message.queue.js';
import { OutboundMessageWorker } from './outbound-message.worker.js';
import { OutboundMessagesService } from './outbound-messages.service.js';

@Module({
  imports: [ChannelsModule, TenantsModule, MembershipsModule, KnowledgeModule, AiModule],
  controllers: [ConversationsController],
  providers: [
    ConversationIngestionService,
    ConversationsService,
    InboxEventsService,
    InboxAiService,
    InboxAiReplyQueue,
    InboxAiAutoReplyService,
    InboxAiReplyWorker,
    OutboundMessageQueue,
    OutboundMessagesService,
    OutboundMessageWorker,
  ],
  exports: [
    ConversationIngestionService,
    ConversationsService,
    InboxEventsService,
    InboxAiService,
    InboxAiAutoReplyService,
  ],
})
export class ConversationsModule {}
