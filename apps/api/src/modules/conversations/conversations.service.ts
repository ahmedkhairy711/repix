import { randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { AuthErrorCode, ConversationStatus, PREVIEWABLE_ATTACHMENT_KINDS } from '@repix/contracts';
import type {
  ConversationDetailDto,
  ConversationListDto,
  ConversationSummaryDto,
  MessageDto,
  UnreadSummaryDto,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import { ChannelProviderRegistry } from '../channels/channel-provider.registry.js';
import { ChannelsService } from '../channels/channels.service.js';
import { decodeConversationCursor, encodeConversationCursor } from './conversation-cursor.js';
import {
  conversationSummaryInclude,
  messageInclude,
  storedAttachments,
  toConversationSummary,
  toMessageDto,
} from './conversation-mappers.js';
import { OutboundMessagesService } from './outbound-messages.service.js';
import { replyWindow } from './reply-window.js';

const PAGE_SIZE = 30;
const THREAD_LIMIT = 200;
const UNREAD_CAP = 99;
const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const SHOWABLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface AttachmentContent {
  contentType: string;
  data: Buffer;
}

function attachmentNotFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.AttachmentNotFound,
    message: 'Attachment not found.',
  });
}

function conversationNotFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.ConversationNotFound,
    message: 'Conversation not found.',
  });
}

export interface ListConversationsParams {
  status: ConversationStatus;
  q?: string;
  cursor?: string;
}

@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbound: OutboundMessagesService,
    private readonly channels: ChannelsService,
    private readonly registry: ChannelProviderRegistry,
  ) {}

  /** Unread customer messages per conversation for one member. Messages count by arrival time. */
  private async unreadCounts(
    userId: string,
    conversationIds: string[],
  ): Promise<Map<string, number>> {
    if (conversationIds.length === 0) {
      return new Map();
    }
    const rows = await this.prisma.$queryRaw<{ conversation_id: string; unread: number }[]>`
      SELECT m.conversation_id, LEAST(COUNT(*), ${UNREAD_CAP})::int AS unread
      FROM messages m
      LEFT JOIN conversation_read_states r
        ON r.conversation_id = m.conversation_id AND r.user_id = ${userId}::uuid
      WHERE m.conversation_id = ANY(${conversationIds}::uuid[])
        AND m.direction = 'inbound'
        AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)
      GROUP BY m.conversation_id`;
    return new Map(rows.map((row) => [row.conversation_id, row.unread]));
  }

  /** The identifiers other modules need to attach records to a conversation. */
  async conversationRef(
    tenantId: string,
    conversationId: string,
  ): Promise<{ id: string; contactId: string; channelId: string }> {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      select: { id: true, contactId: true, channelId: true },
    });
    if (!conversation) {
      throw conversationNotFound();
    }
    return conversation;
  }

  async unreadSummary(tenantId: string, userId: string): Promise<UnreadSummaryDto> {
    const rows = await this.prisma.$queryRaw<{ conversations: number }[]>`
      SELECT COUNT(*)::int AS conversations
      FROM conversations c
      LEFT JOIN conversation_read_states r
        ON r.conversation_id = c.id AND r.user_id = ${userId}::uuid
      WHERE c.tenant_id = ${tenantId}::uuid
        AND c.status IN ('open', 'pending')
        AND EXISTS (
          SELECT 1 FROM messages m
          WHERE m.conversation_id = c.id
            AND m.direction = 'inbound'
            AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at)
        )`;
    return { conversations: rows[0]?.conversations ?? 0 };
  }

  async markRead(tenantId: string, conversationId: string, userId: string): Promise<void> {
    const exists = await this.prisma.conversation.count({
      where: { id: conversationId, tenantId },
    });
    if (exists === 0) {
      throw conversationNotFound();
    }
    const now = new Date();
    await this.prisma.conversationReadState.upsert({
      where: { conversationId_userId: { conversationId, userId } },
      create: { tenantId, conversationId, userId, lastReadAt: now },
      update: { lastReadAt: now },
    });
  }

  /** Fetches an image from the channel on demand. Nothing is stored. */
  async getAttachment(
    tenantId: string,
    conversationId: string,
    messageId: string,
    index: number,
  ): Promise<AttachmentContent> {
    const message = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId, tenantId },
      include: { channel: true },
    });
    const attachment = message ? storedAttachments(message.attachments)[index] : undefined;
    const previewable = PREVIEWABLE_ATTACHMENT_KINDS.some((kind) => kind === attachment?.kind);
    if (!message || !attachment?.externalId || !previewable) {
      throw attachmentNotFound();
    }

    const unavailable = new BadGatewayException({
      code: AuthErrorCode.MediaUnavailable,
      message: 'This image is no longer available from the channel.',
    });
    let credentials;
    try {
      credentials = await this.channels.getCredentials(tenantId, message.channelId);
    } catch {
      throw unavailable;
    }
    const result = await this.registry.get(message.channel.provider).fetchMedia({
      credentials,
      externalAccountId: message.channel.externalAccountId,
      mediaId: attachment.externalId,
      maxBytes: MAX_MEDIA_BYTES,
    });
    const contentType =
      result.outcome === 'fetched' ? result.contentType.split(';')[0]?.trim() : '';
    if (result.outcome !== 'fetched' || !contentType || !SHOWABLE_IMAGE_TYPES.has(contentType)) {
      throw unavailable;
    }
    return { contentType, data: result.data };
  }

  async list(
    tenantId: string,
    userId: string,
    params: ListConversationsParams,
  ): Promise<ConversationListDto> {
    const cursor = params.cursor ? decodeConversationCursor(params.cursor) : null;
    if (params.cursor && !cursor) {
      throw new BadRequestException({
        code: AuthErrorCode.ValidationError,
        message: 'Invalid cursor.',
      });
    }
    const q = params.q?.trim();

    const where: Prisma.ConversationWhereInput = {
      tenantId,
      status: params.status,
      lastMessageAt: { not: null },
      ...(q
        ? {
            contact: {
              OR: [
                { displayName: { contains: q, mode: 'insensitive' } },
                { externalContactId: { contains: q } },
              ],
            },
          }
        : {}),
      ...(cursor
        ? {
            OR: [
              { lastMessageAt: { lt: cursor.lastMessageAt } },
              { lastMessageAt: cursor.lastMessageAt, id: { lt: cursor.id } },
            ],
          }
        : {}),
    };

    const rows = await this.prisma.conversation.findMany({
      where,
      include: conversationSummaryInclude,
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: PAGE_SIZE + 1,
    });
    const page = rows.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    const unread = await this.unreadCounts(
      userId,
      page.map((row) => row.id),
    );
    return {
      items: page.map((row) => toConversationSummary(row, unread.get(row.id) ?? 0)),
      nextCursor:
        rows.length > PAGE_SIZE && last?.lastMessageAt
          ? encodeConversationCursor({ lastMessageAt: last.lastMessageAt, id: last.id })
          : null,
    };
  }

  async get(
    tenantId: string,
    userId: string,
    conversationId: string,
  ): Promise<ConversationDetailDto> {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      include: conversationSummaryInclude,
    });
    if (!conversation) {
      throw conversationNotFound();
    }
    const messages = await this.prisma.message.findMany({
      where: { conversationId, tenantId },
      include: messageInclude,
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      take: THREAD_LIMIT,
    });
    const unread = await this.unreadCounts(userId, [conversation.id]);
    return {
      conversation: toConversationSummary(conversation, unread.get(conversation.id) ?? 0),
      messages: messages.toReversed().map(toMessageDto),
    };
  }

  /** Stores the reply as pending and queues it. Repeating a client message ID returns the original. */
  async sendMessage(
    tenantId: string,
    conversationId: string,
    input: { text: string; clientMessageId: string },
    userId: string,
  ): Promise<MessageDto> {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      include: { channel: true },
    });
    if (!conversation) {
      throw conversationNotFound();
    }

    const existing = await this.findByClientId(conversationId, input.clientMessageId);
    if (existing) {
      return toMessageDto(existing);
    }

    if (conversation.channel.status === 'disconnected') {
      throw new ConflictException({
        code: AuthErrorCode.ChannelUnavailable,
        message: 'This channel is disconnected.',
      });
    }
    if (!replyWindow(conversation.channel.provider, conversation.lastInboundAt).open) {
      throw new UnprocessableEntityException({
        code: AuthErrorCode.ReplyWindowClosed,
        message: 'The reply window for this conversation has closed.',
      });
    }

    const now = new Date();
    const id = randomUUID();
    await this.prisma.$transaction(async (tx) => {
      await tx.message.createMany({
        data: {
          id,
          tenantId,
          channelId: conversation.channelId,
          conversationId,
          direction: 'outbound',
          source: 'agent',
          type: 'text',
          text: input.text.trim(),
          deliveryStatus: 'pending',
          sentByUserId: userId,
          clientMessageId: input.clientMessageId,
          occurredAt: now,
        },
        skipDuplicates: true,
      });
      await tx.conversation.updateMany({
        where: {
          id: conversationId,
          OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: now } }],
        },
        data: { lastMessageAt: now },
      });
    });

    const message = await this.findByClientId(conversationId, input.clientMessageId);
    if (!message) {
      throw new Error('Stored message is missing');
    }
    if (message.id === id) {
      await this.outbound.enqueue(message);
      // Replying means the member has seen the conversation.
      await this.markRead(tenantId, conversationId, userId);
    }
    return toMessageDto(message);
  }

  async retryMessage(
    tenantId: string,
    conversationId: string,
    messageId: string,
  ): Promise<MessageDto> {
    const resentAt = new Date();
    const updated = await this.prisma.message.updateManyAndReturn({
      where: {
        id: messageId,
        conversationId,
        tenantId,
        direction: 'outbound',
        source: 'agent',
        deliveryStatus: 'failed',
      },
      // The customer receives it now, after anything they wrote meanwhile, so it takes this moment.
      data: {
        deliveryStatus: 'pending',
        deliveryErrorCode: null,
        sendAttempts: 0,
        sendingAt: null,
        occurredAt: resentAt,
      },
    });
    const message = updated[0];
    if (!message) {
      const exists = await this.prisma.message.count({
        where: { id: messageId, conversationId, tenantId },
      });
      if (exists === 0) {
        throw conversationNotFound();
      }
      throw new ConflictException({
        code: AuthErrorCode.MessageNotRetryable,
        message: 'Only failed replies can be sent again.',
      });
    }
    await this.prisma.conversation.updateMany({
      where: {
        id: conversationId,
        tenantId,
        OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: resentAt } }],
      },
      data: { lastMessageAt: resentAt },
    });
    // A fresh key, because the failed attempt's job may still be retained.
    await this.outbound.enqueue({ id: message.id, sendAttempts: Date.now() });
    const reloaded = await this.prisma.message.findUniqueOrThrow({
      where: { id: message.id },
      include: messageInclude,
    });
    return toMessageDto(reloaded);
  }

  async updateStatus(
    tenantId: string,
    userId: string,
    conversationId: string,
    status: ConversationStatus,
    expectedVersion: number,
  ): Promise<ConversationSummaryDto> {
    const updated = await this.prisma.conversation.updateMany({
      where: { id: conversationId, tenantId, version: expectedVersion },
      data: { status, version: { increment: 1 } },
    });
    if (updated.count === 0) {
      const exists = await this.prisma.conversation.count({
        where: { id: conversationId, tenantId },
      });
      if (exists === 0) {
        throw conversationNotFound();
      }
      throw new ConflictException({
        code: AuthErrorCode.ConversationVersionConflict,
        message: 'This conversation changed. Reload and try again.',
      });
    }
    const conversation = await this.prisma.conversation.findFirstOrThrow({
      where: { id: conversationId, tenantId },
      include: conversationSummaryInclude,
    });
    const unread = await this.unreadCounts(userId, [conversation.id]);
    return toConversationSummary(conversation, unread.get(conversation.id) ?? 0);
  }

  private findByClientId(conversationId: string, clientMessageId: string) {
    return this.prisma.message.findUnique({
      where: { conversationId_clientMessageId: { conversationId, clientMessageId } },
      include: messageInclude,
    });
  }
}
