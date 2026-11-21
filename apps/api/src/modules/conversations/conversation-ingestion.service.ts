import { randomUUID } from 'node:crypto';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  NormalizedMessageEvent,
  NormalizedStatusEvent,
} from '../channels/contracts/channel-provider.js';
import type {
  RoutedWebhookEvent,
  WebhookEventHandler,
} from '../webhook-events/webhook-event.handler.js';
import { replaceableDeliveryStatuses } from './delivery-status.policy.js';
import { InboxAiReplyQueue } from './inbox-ai-reply.queue.js';
import { InboxEventsService } from './inbox-events.service.js';

/** Writes routed channel events into contacts, conversations, and messages. Safe to repeat. */
@Injectable()
export class ConversationIngestionService implements WebhookEventHandler {
  private readonly logger = new Logger(ConversationIngestionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly aiReplyQueue?: InboxAiReplyQueue,
    @Optional() private readonly inboxEvents?: InboxEventsService,
  ) {}

  async handle({ tenantId, channelId, event }: RoutedWebhookEvent): Promise<void> {
    if (event.kind === 'message') {
      await this.recordMessage(tenantId, channelId, event);
    } else {
      await this.recordStatus(tenantId, channelId, event);
    }
  }

  private async recordMessage(
    tenantId: string,
    channelId: string,
    event: NormalizedMessageEvent,
  ): Promise<void> {
    const inbound = event.direction === 'inbound';
    const messageId = randomUUID();

    const enqueuedTarget = await this.prisma.$transaction(async (tx) => {
      const contact = await tx.contact.upsert({
        where: {
          channelId_externalContactId: { channelId, externalContactId: event.externalContactId },
        },
        create: {
          tenantId,
          channelId,
          externalContactId: event.externalContactId,
          displayName: event.contactDisplayName,
        },
        update: event.contactDisplayName ? { displayName: event.contactDisplayName } : {},
      });
      const conversation = await tx.conversation.upsert({
        where: {
          channelId_externalConversationId: {
            channelId,
            externalConversationId: event.externalConversationId,
          },
        },
        create: {
          tenantId,
          channelId,
          contactId: contact.id,
          externalConversationId: event.externalConversationId,
        },
        update: {},
      });
      if (contact.tenantId !== tenantId || conversation.tenantId !== tenantId) {
        throw new Error('Conversation belongs to another workspace');
      }

      const inserted = await tx.message.createMany({
        data: {
          id: messageId,
          tenantId,
          channelId,
          conversationId: conversation.id,
          externalMessageId: event.externalMessageId,
          direction: event.direction,
          source: inbound ? 'customer' : 'external',
          type: event.messageType,
          text: event.text,
          attachments: event.attachments.map((attachment) => ({ ...attachment })),
          deliveryStatus: inbound ? null : 'sent',
          occurredAt: event.occurredAt,
        },
        skipDuplicates: true,
      });
      if (inserted.count === 0) {
        return null;
      }

      // Conditional updates, so a late-arriving older message never moves times backwards.
      await tx.conversation.updateMany({
        where: {
          id: conversation.id,
          OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: event.occurredAt } }],
        },
        data: { lastMessageAt: event.occurredAt },
      });
      if (inbound) {
        await tx.conversation.updateMany({
          where: {
            id: conversation.id,
            OR: [{ lastInboundAt: null }, { lastInboundAt: { lt: event.occurredAt } }],
          },
          data: { lastInboundAt: event.occurredAt },
        });
        await tx.conversation.updateMany({
          where: { id: conversation.id, status: 'closed' },
          data: { status: 'open', version: { increment: 1 } },
        });
      }

      if (
        inbound &&
        event.messageType === 'text' &&
        Boolean(event.text?.trim()) &&
        conversation.aiPausedAt === null
      ) {
        return {
          conversationId: conversation.id,
          inboundMessageId: messageId,
          shouldEnqueueAi: true,
        };
      }
      return {
        conversationId: conversation.id,
        inboundMessageId: messageId,
        shouldEnqueueAi: false,
      };
    });

    if (enqueuedTarget) {
      this.inboxEvents?.publish(tenantId, {
        type: 'message.created',
        conversationId: enqueuedTarget.conversationId,
        messageId: enqueuedTarget.inboundMessageId,
      });
    }

    if (enqueuedTarget?.shouldEnqueueAi && this.aiReplyQueue) {
      const aiConfig = await this.prisma.tenantAiConfig.findUnique({
        where: { tenantId },
        select: { autoReplyEnabled: true },
      });
      if (aiConfig?.autoReplyEnabled) {
        await this.aiReplyQueue
          .enqueue({
            tenantId,
            conversationId: enqueuedTarget.conversationId,
            inboundMessageId: enqueuedTarget.inboundMessageId,
          })
          .catch((error: unknown) => {
            this.logger.warn(
              `Could not queue AI auto-reply for conversation ${enqueuedTarget.conversationId}: ${error instanceof Error ? error.name : 'Error'}`,
            );
          });
      }
    }
  }

  /** Statuses for messages Repix did not send match nothing and are ignored. */
  private async recordStatus(
    tenantId: string,
    channelId: string,
    event: NormalizedStatusEvent,
  ): Promise<void> {
    const updated = await this.prisma.message.updateMany({
      where: {
        tenantId,
        channelId,
        externalMessageId: event.externalMessageId,
        direction: 'outbound',
        deliveryStatus: { in: replaceableDeliveryStatuses(event.status) },
      },
      data: {
        deliveryStatus: event.status,
        deliveryErrorCode: event.status === 'failed' ? event.errorCode : null,
      },
    });
    if (updated.count > 0) {
      this.inboxEvents?.publish(tenantId, { type: 'message.status_updated' });
    }
  }
}
