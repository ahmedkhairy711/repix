import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, Logger, Optional } from '@nestjs/common';
import { AiHandoffReason, AiPauseReason, ConversationStatus } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { InboxAiService } from './inbox-ai.service.js';
import { InboxEventsService } from './inbox-events.service.js';
import { OutboundMessagesService } from './outbound-messages.service.js';
import { replyWindow } from './reply-window.js';

export type AutoReplyOutcome =
  | { status: 'replied'; messageId: string; leadCaptured: boolean }
  | { status: 'paused_for_handoff'; reason: AiHandoffReason; leadCaptured: boolean }
  | {
      status: 'skipped';
      reason:
        | 'disabled'
        | 'not_found'
        | 'paused'
        | 'closed'
        | 'channel_unavailable'
        | 'reply_window_closed'
        | 'already_replied'
        | 'stale_state';
    };

const HANDOFF_TO_PAUSE_REASON: Record<AiHandoffReason, AiPauseReason> = {
  [AiHandoffReason.CustomerRequestedHuman]: AiPauseReason.CustomerRequestedHuman,
  [AiHandoffReason.SensitiveOrMedical]: AiPauseReason.SensitiveOrMedical,
  [AiHandoffReason.ConversationClosed]: AiPauseReason.ConversationClosed,
  [AiHandoffReason.NoGroundedKnowledge]: AiPauseReason.NoGroundedKnowledge,
  [AiHandoffReason.None]: AiPauseReason.NoGroundedKnowledge,
};

function mapHandoffToPauseReason(reason: AiHandoffReason): AiPauseReason {
  return HANDOFF_TO_PAUSE_REASON[reason];
}

/**
 * Safe asynchronous auto-reply orchestrator (`022-inbox-ai-auto-reply`).
 *
 * Enforces Constitution §3.6:
 * - Opt-in per workspace (`tenant_ai_configs.auto_reply_enabled`).
 * - Strictly grounded in approved Knowledge Entries via `InboxAiService`.
 * - Automatically pauses AI when handoff is recommended.
 * - Atomically re-verifies conversation state, version, pause status, and absence of human
 *   takeover BEFORE persisting or queueing the outbound AI reply.
 */
@Injectable()
export class InboxAiAutoReplyService {
  private readonly logger = new Logger(InboxAiAutoReplyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly inboxAi: InboxAiService,
    private readonly outbound: OutboundMessagesService,
    @Optional() private readonly inboxEvents?: InboxEventsService,
  ) {}

  async processInboundMessage(
    tenantId: string,
    conversationId: string,
    inboundMessageId: string,
  ): Promise<AutoReplyOutcome> {
    const aiConfig = await this.prisma.tenantAiConfig.findUnique({
      where: { tenantId },
      select: { autoReplyEnabled: true },
    });
    if (!aiConfig?.autoReplyEnabled) {
      return { status: 'skipped', reason: 'disabled' };
    }

    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      include: { channel: true },
    });
    if (!conversation) {
      return { status: 'skipped', reason: 'not_found' };
    }
    if (conversation.aiPausedAt !== null) {
      return { status: 'skipped', reason: 'paused' };
    }
    if (conversation.status === ConversationStatus.Closed) {
      return { status: 'skipped', reason: 'closed' };
    }
    if (conversation.channel.status === 'disconnected') {
      return { status: 'skipped', reason: 'channel_unavailable' };
    }
    if (!replyWindow(conversation.channel.provider, conversation.lastInboundAt).open) {
      return { status: 'skipped', reason: 'reply_window_closed' };
    }

    const clientMessageId = `ai-reply:${inboundMessageId}`;
    const existingReply = await this.prisma.message.findUnique({
      where: { conversationId_clientMessageId: { conversationId, clientMessageId } },
      select: { id: true },
    });
    if (existingReply) {
      return { status: 'skipped', reason: 'already_replied' };
    }

    const triggerMessage = await this.prisma.message.findFirst({
      where: { id: inboundMessageId, conversationId, tenantId, direction: 'inbound' },
      select: { createdAt: true },
    });
    if (!triggerMessage) {
      return { status: 'skipped', reason: 'not_found' };
    }

    let draft;
    try {
      draft = await this.inboxAi.suggestReply(tenantId, null, conversationId, conversation.version);
    } catch (error: unknown) {
      if (error instanceof ConflictException) {
        return { status: 'skipped', reason: 'stale_state' };
      }
      throw error;
    }

    const leadCaptured = draft.extractedLeadSignals.phone
      ? await this.captureLeadPhoneSignalIfAbsent(
          tenantId,
          conversation.channelId,
          conversation.contactId,
          conversation.id,
          draft.extractedLeadSignals.phone,
        )
      : false;

    if (draft.handoffRecommended || !draft.grounded || !draft.suggestedReply) {
      const pauseReason = mapHandoffToPauseReason(draft.handoffReason);
      await this.prisma.conversation.updateMany({
        where: { id: conversationId, tenantId, aiPausedAt: null },
        data: {
          aiPausedAt: new Date(),
          aiPauseReason: pauseReason,
          version: { increment: 1 },
        },
      });
      this.inboxEvents?.publish(tenantId, {
        type: 'conversation.updated',
        conversationId,
      });
      this.logger.log(
        { tenantId, conversationId, reason: draft.handoffReason },
        'Paused AI auto-reply and recommended human handoff',
      );
      return {
        status: 'paused_for_handoff',
        reason: draft.handoffReason,
        leadCaptured,
      };
    }

    const replyText = draft.suggestedReply.trim();
    const now = new Date();
    const messageId = randomUUID();

    // Atomic pre-send re-check: verify no human took over, paused AI, or closed the thread while drafting.
    const stored = await this.prisma.$transaction(async (tx) => {
      const fresh = await tx.conversation.findFirst({
        where: { id: conversationId, tenantId },
        select: { status: true, version: true, aiPausedAt: true },
      });
      if (
        !fresh ||
        fresh.aiPausedAt !== null ||
        fresh.status === ConversationStatus.Closed ||
        fresh.version !== conversation.version
      ) {
        return null;
      }

      const agentRepliedMeanwhile = await tx.message.count({
        where: {
          tenantId,
          conversationId,
          direction: 'outbound',
          source: 'agent',
          createdAt: { gt: triggerMessage.createdAt },
        },
      });
      if (agentRepliedMeanwhile > 0) {
        return null;
      }

      const inserted = await tx.message.createMany({
        data: {
          id: messageId,
          tenantId,
          channelId: conversation.channelId,
          conversationId,
          direction: 'outbound',
          source: 'ai',
          type: 'text',
          text: replyText,
          deliveryStatus: 'pending',
          clientMessageId,
          occurredAt: now,
        },
        skipDuplicates: true,
      });
      if (inserted.count === 0) {
        return null;
      }

      await tx.conversation.updateMany({
        where: {
          id: conversationId,
          OR: [{ lastMessageAt: null }, { lastMessageAt: { lt: now } }],
        },
        data: { lastMessageAt: now },
      });

      return { id: messageId, sendAttempts: 0 };
    });

    if (!stored) {
      return { status: 'skipped', reason: 'stale_state' };
    }

    await this.outbound.enqueue(stored);
    this.inboxEvents?.publish(tenantId, {
      type: 'message.created',
      conversationId,
      messageId: stored.id,
    });
    return { status: 'replied', messageId: stored.id, leadCaptured };
  }

  /** Creates a new Lead with a phone note only if the conversation does not already have a Lead. */
  private async captureLeadPhoneSignalIfAbsent(
    tenantId: string,
    channelId: string,
    contactId: string,
    conversationId: string,
    phone: string,
  ): Promise<boolean> {
    const existing = await this.prisma.lead.findUnique({
      where: { conversationId },
      select: { id: true },
    });
    if (existing) {
      return false;
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const created = await tx.lead.create({
          data: {
            tenantId,
            channelId,
            contactId,
            conversationId,
            status: 'new',
            interest: `Auto-captured phone: ${phone}`,
          },
          select: { id: true },
        });
        await tx.leadActivity.create({
          data: {
            tenantId,
            leadId: created.id,
            type: 'created',
            body: `Customer shared phone number: ${phone}`,
          },
        });
      });
      return true;
    } catch {
      // Unique constraint race if a human agent created a Lead concurrently — safely ignored.
      return false;
    }
  }
}
