import { Test } from '@nestjs/testing';
import {
  AiHandoffReason,
  AiPauseReason,
  ChannelProviderKind,
  ConversationStatus,
} from '@repix/contracts';
import type { SuggestAiReplyResultDto } from '@repix/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { InboxAiAutoReplyService } from './inbox-ai-auto-reply.service.js';
import { InboxAiService } from './inbox-ai.service.js';
import { OutboundMessagesService } from './outbound-messages.service.js';

describe('InboxAiAutoReplyService', () => {
  const findAiConfig = vi.fn<() => Promise<{ autoReplyEnabled: boolean } | null>>();
  const findConversation = vi.fn<() => Promise<unknown>>();
  const updateConversations = vi.fn<() => Promise<{ count: number }>>();
  const findUniqueMessage = vi.fn<() => Promise<unknown>>();
  const findFirstMessage = vi.fn<() => Promise<unknown>>();
  const countMessages = vi.fn<() => Promise<number>>();
  const createManyMessages = vi.fn<() => Promise<{ count: number }>>();
  const findUniqueLead = vi.fn<() => Promise<unknown>>();
  const createLead = vi.fn<() => Promise<{ id: string }>>();
  const createLeadActivity = vi.fn<() => Promise<unknown>>();
  const suggestReply = vi.fn<() => Promise<SuggestAiReplyResultDto>>();
  const enqueueOutbound = vi.fn<() => Promise<void>>();

  let service: InboxAiAutoReplyService;

  beforeEach(async () => {
    vi.clearAllMocks();
    const tx = {
      conversation: { findFirst: findConversation, updateMany: updateConversations },
      message: { count: countMessages, createMany: createManyMessages },
      lead: { create: createLead },
      leadActivity: { create: createLeadActivity },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        InboxAiAutoReplyService,
        {
          provide: PrismaService,
          useValue: {
            tenantAiConfig: { findUnique: findAiConfig },
            conversation: { findFirst: findConversation, updateMany: updateConversations },
            message: { findUnique: findUniqueMessage, findFirst: findFirstMessage },
            lead: { findUnique: findUniqueLead },
            $transaction: vi.fn<(cb: (client: typeof tx) => Promise<unknown>) => Promise<unknown>>(
              (cb) => cb(tx),
            ),
          },
        },
        { provide: InboxAiService, useValue: { suggestReply } },
        { provide: OutboundMessagesService, useValue: { enqueue: enqueueOutbound } },
      ],
    }).compile();

    service = moduleRef.get(InboxAiAutoReplyService);
  });

  it('skips cleanly when workspace auto-reply is disabled', async () => {
    findAiConfig.mockResolvedValueOnce({ autoReplyEnabled: false });

    const outcome = await service.processInboundMessage('t-1', 'c-1', 'm-1');
    expect(outcome).toEqual({ status: 'skipped', reason: 'disabled' });
    expect(suggestReply).not.toHaveBeenCalled();
  });

  it('skips cleanly when AI is already paused on the conversation', async () => {
    findAiConfig.mockResolvedValueOnce({ autoReplyEnabled: true });
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      status: ConversationStatus.Open,
      version: 2,
      aiPausedAt: new Date(),
      lastInboundAt: new Date(),
      channel: { provider: ChannelProviderKind.WhatsApp, status: 'connected' },
    });

    const outcome = await service.processInboundMessage('t-1', 'c-1', 'm-1');
    expect(outcome).toEqual({ status: 'skipped', reason: 'paused' });
    expect(suggestReply).not.toHaveBeenCalled();
  });

  it('pauses AI and sends nothing when handoff is recommended', async () => {
    findAiConfig.mockResolvedValueOnce({ autoReplyEnabled: true });
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      channelId: 'ch-1',
      contactId: 'ct-1',
      status: ConversationStatus.Open,
      version: 1,
      aiPausedAt: null,
      lastInboundAt: new Date(),
      channel: { provider: ChannelProviderKind.WhatsApp, status: 'connected' },
    });
    findUniqueMessage.mockResolvedValueOnce(null);
    findFirstMessage.mockResolvedValueOnce({ createdAt: new Date() });
    suggestReply.mockResolvedValueOnce({
      conversationId: 'c-1',
      conversationVersion: 1,
      suggestedReply: null,
      grounded: false,
      handoffRecommended: true,
      handoffReason: AiHandoffReason.CustomerRequestedHuman,
      sources: [],
      extractedLeadSignals: { phone: null },
      provider: null,
      model: null,
      latencyMs: 5,
    });
    updateConversations.mockResolvedValueOnce({ count: 1 });

    const outcome = await service.processInboundMessage('t-1', 'c-1', 'm-1');
    expect(outcome).toEqual({
      status: 'paused_for_handoff',
      reason: AiHandoffReason.CustomerRequestedHuman,
      leadCaptured: false,
    });
    expect(updateConversations).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          aiPauseReason: AiPauseReason.CustomerRequestedHuman,
        }),
      }),
    );
    expect(enqueueOutbound).not.toHaveBeenCalled();
  });

  it('aborts sending if a human agent took over while LLM was generating', async () => {
    findAiConfig.mockResolvedValueOnce({ autoReplyEnabled: true });
    findConversation
      .mockResolvedValueOnce({
        id: 'c-1',
        channelId: 'ch-1',
        contactId: 'ct-1',
        status: ConversationStatus.Open,
        version: 1,
        aiPausedAt: null,
        lastInboundAt: new Date(),
        channel: { provider: ChannelProviderKind.WhatsApp, status: 'connected' },
      })
      .mockResolvedValueOnce({
        status: ConversationStatus.Open,
        version: 1,
        aiPausedAt: new Date(), // Human replied meanwhile!
      });
    findUniqueMessage.mockResolvedValueOnce(null);
    findFirstMessage.mockResolvedValueOnce({ createdAt: new Date() });
    suggestReply.mockResolvedValueOnce({
      conversationId: 'c-1',
      conversationVersion: 1,
      suggestedReply: 'Dental cleaning is 600 EGP.',
      grounded: true,
      handoffRecommended: false,
      handoffReason: AiHandoffReason.None,
      sources: [{ id: 'kb-1', type: 'service', title: 'Dental Cleaning' }],
      extractedLeadSignals: { phone: null },
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      latencyMs: 120,
    });

    const outcome = await service.processInboundMessage('t-1', 'c-1', 'm-1');
    expect(outcome).toEqual({ status: 'skipped', reason: 'stale_state' });
    expect(createManyMessages).not.toHaveBeenCalled();
    expect(enqueueOutbound).not.toHaveBeenCalled();
  });

  it('stores grounded AI reply, enqueues outbound delivery, and auto-captures lead phone signal', async () => {
    findAiConfig.mockResolvedValueOnce({ autoReplyEnabled: true });
    findConversation
      .mockResolvedValueOnce({
        id: 'c-1',
        channelId: 'ch-1',
        contactId: 'ct-1',
        status: ConversationStatus.Open,
        version: 1,
        aiPausedAt: null,
        lastInboundAt: new Date(),
        channel: { provider: ChannelProviderKind.WhatsApp, status: 'connected' },
      })
      .mockResolvedValueOnce({
        status: ConversationStatus.Open,
        version: 1,
        aiPausedAt: null,
      });
    findUniqueMessage.mockResolvedValueOnce(null);
    findFirstMessage.mockResolvedValueOnce({ createdAt: new Date() });
    suggestReply.mockResolvedValueOnce({
      conversationId: 'c-1',
      conversationVersion: 1,
      suggestedReply: 'Dental cleaning is 600 EGP.',
      grounded: true,
      handoffRecommended: false,
      handoffReason: AiHandoffReason.None,
      sources: [{ id: 'kb-1', type: 'service', title: 'Dental Cleaning' }],
      extractedLeadSignals: { phone: '01099887766' },
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      latencyMs: 120,
    });
    findUniqueLead.mockResolvedValueOnce(null);
    createLead.mockResolvedValueOnce({ id: 'lead-1' });
    createLeadActivity.mockResolvedValueOnce({ id: 'act-1' });
    countMessages.mockResolvedValueOnce(0);
    createManyMessages.mockResolvedValueOnce({ count: 1 });
    updateConversations.mockResolvedValueOnce({ count: 1 });
    enqueueOutbound.mockResolvedValueOnce(undefined);

    const outcome = await service.processInboundMessage('t-1', 'c-1', 'm-1');
    expect(outcome).toMatchObject({ status: 'replied', leadCaptured: true });
    expect(createLead).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          conversationId: 'c-1',
          interest: 'Auto-captured phone: 01099887766',
        }),
      }),
    );
    expect(enqueueOutbound).toHaveBeenCalledTimes(1);
  });
});
