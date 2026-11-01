import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { ChannelProviderRegistry } from '../channels/channel-provider.registry.js';
import { ChannelsService } from '../channels/channels.service.js';
import { MAX_SEND_ATTEMPTS, OutboundMessageQueue } from './outbound-message.queue.js';

const STALE_SENDING_MS = 5 * 60_000;
const REQUEUE_AFTER_MS = 60_000;
const SWEEP_BATCH = 100;

export function sendJobKey(message: { id: string; sendAttempts: number }): string {
  return `${message.id}-${String(message.sendAttempts)}`;
}

/** Sends queued agent replies through the channel provider. */
@Injectable()
export class OutboundMessagesService {
  private readonly logger = new Logger(OutboundMessagesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly channels: ChannelsService,
    private readonly registry: ChannelProviderRegistry,
    private readonly queue: OutboundMessageQueue,
  ) {}

  /** Queues a send; if Redis is down, the sweep picks the message up later. */
  async enqueue(message: { id: string; sendAttempts: number }): Promise<void> {
    await this.queue.enqueue(message.id, sendJobKey(message)).catch((error: unknown) => {
      this.logger.warn(
        `Could not queue message ${message.id}: ${error instanceof Error ? error.name : 'Error'}`,
      );
    });
  }

  /** One attempt. Rethrows a retryable failure so the queue applies backoff. */
  async send(messageId: string, now: Date = new Date()): Promise<void> {
    const claimed = await this.prisma.message.updateManyAndReturn({
      where: {
        id: messageId,
        direction: 'outbound',
        deliveryStatus: 'pending',
        OR: [
          { sendingAt: null },
          { sendingAt: { lt: new Date(now.getTime() - STALE_SENDING_MS) } },
        ],
      },
      data: { sendingAt: now, sendAttempts: { increment: 1 } },
    });
    const message = claimed[0];
    if (!message) {
      return;
    }

    const conversation = await this.prisma.conversation.findFirstOrThrow({
      where: { id: message.conversationId, tenantId: message.tenantId },
      include: { channel: true, contact: true },
    });

    let result;
    try {
      if (conversation.channel.status === 'disconnected') {
        await this.fail(message.id, 'CHANNEL_UNAVAILABLE');
        return;
      }
      const credentials = await this.channels.getCredentials(message.tenantId, message.channelId);
      result = await this.registry.get(conversation.channel.provider).sendTextMessage({
        credentials,
        externalAccountId: conversation.channel.externalAccountId,
        externalContactId: conversation.contact.externalContactId,
        text: message.text ?? '',
        // Providers without idempotency keys ignore this; a crash after a send can repeat it.
        idempotencyKey: message.id,
      });
    } catch (error) {
      result = {
        outcome: 'failed' as const,
        retryable: true,
        errorCode: error instanceof Error ? error.name.slice(0, 64) : 'UnknownError',
      };
    }

    if (result.outcome === 'sent') {
      await this.prisma.message.update({
        where: { id: message.id },
        data: {
          externalMessageId: result.externalMessageId,
          deliveryStatus: 'sent',
          deliveryErrorCode: null,
          sendingAt: null,
        },
      });
      return;
    }

    if (!result.retryable || message.sendAttempts >= MAX_SEND_ATTEMPTS) {
      await this.fail(message.id, result.errorCode);
      return;
    }
    await this.prisma.message.update({
      where: { id: message.id },
      data: { sendingAt: null, deliveryErrorCode: result.errorCode },
    });
    throw new Error(`Retryable send failure: ${result.errorCode}`);
  }

  /** Queues sends whose enqueue failed or whose worker died. */
  async sweep(now: Date = new Date()): Promise<void> {
    const pending = await this.prisma.message.findMany({
      where: {
        direction: 'outbound',
        deliveryStatus: 'pending',
        createdAt: { lt: new Date(now.getTime() - REQUEUE_AFTER_MS) },
        OR: [
          { sendingAt: null },
          { sendingAt: { lt: new Date(now.getTime() - STALE_SENDING_MS) } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: SWEEP_BATCH,
    });
    await Promise.all(pending.map((message) => this.enqueue(message)));
  }

  private async fail(messageId: string, errorCode: string): Promise<void> {
    await this.prisma.message.update({
      where: { id: messageId },
      data: { deliveryStatus: 'failed', deliveryErrorCode: errorCode, sendingAt: null },
    });
  }
}
