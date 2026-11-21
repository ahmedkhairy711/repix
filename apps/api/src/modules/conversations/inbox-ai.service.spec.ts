import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AiConfigMode,
  AiFeatureSource,
  AiHandoffReason,
  AiProviderId,
  ConversationStatus,
  KnowledgeEntryState,
  KnowledgeEntryType,
} from '@repix/contracts';
import type { KnowledgeEntryDto, KnowledgePreviewDto } from '@repix/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import type { AiGenerateResult } from '../ai/ai-provider.port.js';
import { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import { InboxAiService } from './inbox-ai.service.js';

function makeServiceEntry(): KnowledgeEntryDto {
  return {
    id: 'kb-1',
    type: KnowledgeEntryType.Service,
    state: KnowledgeEntryState.Approved,
    version: 1,
    content: {
      name: 'Dental Cleaning',
      description: 'Full ultrasonic cleaning and polishing.',
      group: 'Dentistry',
      durationMinutes: 45,
      price: { kind: 'fixed', amountMinor: 60000 },
    },
    pendingContent: null,
    closureStatus: null,
    branchName: null,
    createdByName: null,
    updatedByName: null,
    approvedByName: null,
    pendingByName: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    approvedAt: '2026-01-01T00:00:00.000Z',
    pendingAt: null,
  };
}

describe('InboxAiService', () => {
  const findConversation = vi.fn<() => Promise<unknown>>();
  const findMessages = vi.fn<() => Promise<unknown>>();
  const previewKnowledge = vi.fn<() => Promise<KnowledgePreviewDto>>();
  const generateAi = vi.fn<() => Promise<AiGenerateResult>>();

  let service: InboxAiService;

  beforeEach(async () => {
    vi.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        InboxAiService,
        {
          provide: PrismaService,
          useValue: {
            conversation: { findFirst: findConversation },
            message: { findMany: findMessages },
          },
        },
        {
          provide: KnowledgeSearchService,
          useValue: { preview: previewKnowledge },
        },
        {
          provide: AiExecutionService,
          useValue: { generate: generateAi },
        },
      ],
    }).compile();
    service = moduleRef.get(InboxAiService);
  });

  it('throws NotFoundException when conversation is not in the workspace', async () => {
    findConversation.mockResolvedValueOnce(null);
    await expect(service.suggestReply('t-1', 'u-1', 'c-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(generateAi).not.toHaveBeenCalled();
  });

  it('throws ConflictException when expectedVersion is stale before calling AI', async () => {
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      status: ConversationStatus.Open,
      version: 3,
      tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'ar' },
    });

    await expect(service.suggestReply('t-1', 'u-1', 'c-1', 2)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(generateAi).not.toHaveBeenCalled();
  });

  it('returns immediate handoff without calling LLM when conversation is closed', async () => {
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      status: ConversationStatus.Closed,
      version: 2,
      tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'ar' },
    });
    findMessages.mockResolvedValueOnce([
      { direction: 'inbound', source: 'customer', text: 'سعر الكشف كام؟' },
    ]);

    const result = await service.suggestReply('t-1', 'u-1', 'c-1', 2);
    expect(result.handoffRecommended).toBe(true);
    expect(result.handoffReason).toBe(AiHandoffReason.ConversationClosed);
    expect(result.suggestedReply).toBeNull();
    expect(generateAi).not.toHaveBeenCalled();
  });

  it('returns immediate handoff without calling LLM when customer asks for a human', async () => {
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      status: ConversationStatus.Open,
      version: 1,
      tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'ar' },
    });
    findMessages.mockResolvedValueOnce([
      { direction: 'inbound', source: 'customer', text: 'عايز أكلم موظف لو سمحت' },
    ]);

    const result = await service.suggestReply('t-1', 'u-1', 'c-1');
    expect(result.handoffRecommended).toBe(true);
    expect(result.handoffReason).toBe(AiHandoffReason.CustomerRequestedHuman);
    expect(result.suggestedReply).toBeNull();
    expect(previewKnowledge).not.toHaveBeenCalled();
    expect(generateAi).not.toHaveBeenCalled();
  });

  it('returns immediate handoff without calling LLM for medical advice questions', async () => {
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      status: ConversationStatus.Open,
      version: 1,
      tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'ar' },
    });
    findMessages.mockResolvedValueOnce([
      { direction: 'inbound', source: 'customer', text: 'What antibiotic dosage should I take?' },
    ]);

    const result = await service.suggestReply('t-1', 'u-1', 'c-1');
    expect(result.handoffRecommended).toBe(true);
    expect(result.handoffReason).toBe(AiHandoffReason.SensitiveOrMedical);
    expect(generateAi).not.toHaveBeenCalled();
  });

  it('fails closed without calling LLM when zero approved knowledge entries match', async () => {
    findConversation.mockResolvedValueOnce({
      id: 'c-1',
      status: ConversationStatus.Open,
      version: 1,
      tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'ar' },
    });
    findMessages.mockResolvedValueOnce([
      { direction: 'inbound', source: 'customer', text: 'Do you sell laptops?' },
    ]);
    previewKnowledge.mockResolvedValueOnce({
      terms: ['sell', 'laptops'],
      matches: [],
      closures: [],
    });

    const result = await service.suggestReply('t-1', 'u-1', 'c-1');
    expect(result.grounded).toBe(false);
    expect(result.handoffRecommended).toBe(true);
    expect(result.handoffReason).toBe(AiHandoffReason.NoGroundedKnowledge);
    expect(result.suggestedReply).toBeNull();
    expect(generateAi).not.toHaveBeenCalled();
  });

  it('generates a grounded draft with citations and extracted phone signal', async () => {
    findConversation
      .mockResolvedValueOnce({
        id: 'c-1',
        status: ConversationStatus.Open,
        version: 1,
        tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'en' },
      })
      .mockResolvedValueOnce({
        status: ConversationStatus.Open,
        version: 1,
      });
    findMessages.mockResolvedValueOnce([
      {
        direction: 'inbound',
        source: 'customer',
        text: 'How much is dental cleaning? My phone is 01012345678',
      },
    ]);
    previewKnowledge.mockResolvedValueOnce({
      terms: ['dental', 'cleaning'],
      matches: [{ entry: makeServiceEntry(), matchedTerms: ['dental', 'cleaning'] }],
      closures: [],
    });
    generateAi.mockResolvedValueOnce({
      text: 'Dental cleaning is 600 EGP and takes 45 minutes. Would you like us to book an appointment?',
      toolCalls: [],
      finishReason: 'stop',
      usage: {
        promptTokens: 120,
        completionTokens: 25,
        totalTokens: 145,
        estimatedCostMicroUsd: 50,
      },
      provider: AiProviderId.Gemini,
      model: 'gemini-3.5-flash-lite',
      mode: AiConfigMode.Managed,
      latencyMs: 180,
    });

    const result = await service.suggestReply('t-1', 'u-1', 'c-1', 1);
    expect(result.grounded).toBe(true);
    expect(result.handoffRecommended).toBe(false);
    expect(result.handoffReason).toBe(AiHandoffReason.None);
    expect(result.suggestedReply).toContain('600 EGP');
    expect(result.sources).toEqual([{ id: 'kb-1', type: 'service', title: 'Dental Cleaning' }]);
    expect(result.extractedLeadSignals.phone).toBe('01012345678');
    expect(generateAi).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 't-1',
        featureSource: AiFeatureSource.Messaging,
        actorUserId: 'u-1',
      }),
    );
  });

  it('throws ConflictException if conversation version changes while LLM is generating', async () => {
    findConversation
      .mockResolvedValueOnce({
        id: 'c-1',
        status: ConversationStatus.Open,
        version: 1,
        tenant: { name: 'Noor Clinic', timezone: 'Africa/Cairo', defaultLanguage: 'en' },
      })
      .mockResolvedValueOnce({
        status: ConversationStatus.Pending,
        version: 2,
      });
    findMessages.mockResolvedValueOnce([
      { direction: 'inbound', source: 'customer', text: 'How much is dental cleaning?' },
    ]);
    previewKnowledge.mockResolvedValueOnce({
      terms: ['dental', 'cleaning'],
      matches: [{ entry: makeServiceEntry(), matchedTerms: ['dental'] }],
      closures: [],
    });
    generateAi.mockResolvedValueOnce({
      text: 'Dental cleaning is 600 EGP.',
      toolCalls: [],
      finishReason: 'stop',
      usage: {
        promptTokens: 100,
        completionTokens: 10,
        totalTokens: 110,
        estimatedCostMicroUsd: 40,
      },
      provider: AiProviderId.Gemini,
      model: 'gemini-3.5-flash-lite',
      mode: AiConfigMode.Managed,
      latencyMs: 100,
    });

    await expect(service.suggestReply('t-1', 'u-1', 'c-1', 1)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});
