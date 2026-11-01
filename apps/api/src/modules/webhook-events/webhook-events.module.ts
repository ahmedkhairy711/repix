import { Module } from '@nestjs/common';
import { ChannelsModule } from '../channels/channels.module.js';
import { ConversationIngestionService } from '../conversations/conversation-ingestion.service.js';
import { ConversationsModule } from '../conversations/conversations.module.js';
import { MembershipsModule } from '../memberships/memberships.module.js';
import { TenantsModule } from '../tenants/tenants.module.js';
import { WEBHOOK_EVENT_HANDLER } from './webhook-event.handler.js';
import { WebhookEventQueue } from './webhook-event.queue.js';
import { WebhookEventWorker } from './webhook-event.worker.js';
import { WebhookEventsService } from './webhook-events.service.js';
import { WebhooksController } from './webhooks.controller.js';
import { WorkspaceWebhookEventsController } from './workspace-webhook-events.controller.js';

@Module({
  imports: [ChannelsModule, ConversationsModule, TenantsModule, MembershipsModule],
  controllers: [WebhooksController, WorkspaceWebhookEventsController],
  providers: [
    { provide: WEBHOOK_EVENT_HANDLER, useExisting: ConversationIngestionService },
    WebhookEventQueue,
    WebhookEventsService,
    WebhookEventWorker,
  ],
})
export class WebhookEventsModule {}
