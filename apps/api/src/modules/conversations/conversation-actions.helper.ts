import { BadGatewayException, ConflictException, NotFoundException } from '@nestjs/common';
import { AuthErrorCode, PREVIEWABLE_ATTACHMENT_KINDS, type MessageDto } from '@repix/contracts';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import type { ChannelProviderRegistry } from '../channels/channel-provider.registry.js';
import type { ChannelsService } from '../channels/channels.service.js';
import { messageInclude, storedAttachments, toMessageDto } from './conversation-mappers.js';
import type { OutboundMessagesService } from './outbound-messages.service.js';

const MAX_MEDIA_BYTES = 5 * 1024 * 1024;
const SHOWABLE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface AttachmentContent {
  contentType: string;
  data: Buffer;
}

export function attachmentNotFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.AttachmentNotFound,
    message: 'Attachment not found.',
  });
}

export function conversationNotFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.ConversationNotFound,
    message: 'Conversation not found.',
  });
}

export async function fetchConversationAttachment(
  deps: {
    prisma: PrismaService;
    channels: ChannelsService;
    registry: ChannelProviderRegistry;
  },
  tenantId: string,
  conversationId: string,
  messageId: string,
  index: number,
): Promise<AttachmentContent> {
  const message = await deps.prisma.message.findFirst({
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
    credentials = await deps.channels.getCredentials(tenantId, message.channelId);
  } catch {
    throw unavailable;
  }
  const result = await deps.registry.get(message.channel.provider).fetchMedia({
    credentials,
    externalAccountId: message.channel.externalAccountId,
    mediaId: attachment.externalId,
    maxBytes: MAX_MEDIA_BYTES,
  });
  const contentType = result.outcome === 'fetched' ? result.contentType.split(';')[0]?.trim() : '';
  if (result.outcome !== 'fetched' || !contentType || !SHOWABLE_IMAGE_TYPES.has(contentType)) {
    throw unavailable;
  }
  return { contentType, data: result.data };
}

export async function retryFailedOutboundMessage(
  deps: { prisma: PrismaService; outbound: OutboundMessagesService },
  tenantId: string,
  conversationId: string,
  messageId: string,
): Promise<MessageDto> {
  const resentAt = new Date();
  const updated = await deps.prisma.message.updateManyAndReturn({
    where: {
      id: messageId,
      conversationId,
      tenantId,
      direction: 'outbound',
      source: 'agent',
      deliveryStatus: 'failed',
    },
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
    const exists = await deps.prisma.message.count({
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
  await deps.prisma.conversation.updateMany({
    where: {
      id: conversationId,
      tenantId,
      OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: resentAt } }],
    },
    data: { lastMessageAt: resentAt },
  });
  await deps.outbound.enqueue({ id: message.id, sendAttempts: Date.now() });
  const reloaded = await deps.prisma.message.findUniqueOrThrow({
    where: { id: message.id },
    include: messageInclude,
  });
  return toMessageDto(reloaded);
}
