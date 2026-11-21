import type { ConversationSummaryDto, MessageAttachmentDto, MessageDto } from '@repix/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import { replyWindow } from './reply-window.js';

export const conversationSummaryInclude = {
  channel: true,
  contact: true,
  messages: { orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }], take: 1 },
} satisfies Prisma.ConversationInclude;

type ConversationWithSummary = Prisma.ConversationGetPayload<{
  include: typeof conversationSummaryInclude;
}>;

export const messageInclude = {
  sentByUser: { select: { fullName: true, avatarUrl: true } },
} satisfies Prisma.MessageInclude;

type MessageWithSender = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

export interface StoredAttachment extends MessageAttachmentDto {
  externalId: string | null;
}

/** Attachments as stored, including the provider media ID that never leaves the API. */
export function storedAttachments(value: Prisma.JsonValue): StoredAttachment[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.flatMap((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return [];
    }
    const kind = typeof item.kind === 'string' ? item.kind : null;
    return kind
      ? [
          {
            kind,
            mimeType: typeof item.mimeType === 'string' ? item.mimeType : null,
            externalId: typeof item.externalId === 'string' ? item.externalId : null,
          },
        ]
      : [];
  });
}

function toAttachments(value: Prisma.JsonValue): MessageAttachmentDto[] {
  return storedAttachments(value).map(({ kind, mimeType }) => ({ kind, mimeType }));
}

export function toConversationSummary(
  conversation: ConversationWithSummary,
  unreadCount: number,
  now: Date = new Date(),
): ConversationSummaryDto {
  const last = conversation.messages[0];
  const window = replyWindow(conversation.channel.provider, conversation.lastInboundAt, now);
  return {
    id: conversation.id,
    status: conversation.status,
    version: conversation.version,
    channel: {
      id: conversation.channel.id,
      provider: conversation.channel.provider,
      displayName: conversation.channel.displayName,
    },
    contact: {
      id: conversation.contact.id,
      displayName: conversation.contact.displayName,
      externalContactId: conversation.contact.externalContactId,
    },
    lastMessage: last
      ? {
          text: last.text,
          type: last.type,
          attachmentKind: storedAttachments(last.attachments)[0]?.kind ?? null,
          direction: last.direction,
          occurredAt: last.occurredAt.toISOString(),
        }
      : null,
    lastMessageAt: conversation.lastMessageAt?.toISOString() ?? null,
    replyWindowClosesAt: window.closesAt?.toISOString() ?? null,
    replyWindowOpen: window.open,
    unreadCount,
    aiPaused: conversation.aiPausedAt !== null,
    aiPauseReason: conversation.aiPauseReason,
  };
}

export function toMessageDto(message: MessageWithSender): MessageDto {
  return {
    id: message.id,
    direction: message.direction,
    source: message.source,
    type: message.type,
    text: message.text,
    attachments: toAttachments(message.attachments),
    deliveryStatus: message.deliveryStatus,
    deliveryErrorCode: message.deliveryErrorCode,
    sentByName: message.sentByUser?.fullName ?? null,
    sentByAvatarUrl: message.sentByUser?.avatarUrl ?? null,
    occurredAt: message.occurredAt.toISOString(),
  };
}
