import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  AiConfigMode,
  AiProviderId,
  AiUsageOutcome,
  KnowledgeEntryState,
  KnowledgeEntryType,
  LanguageCode,
  TenantRole,
  type KnowledgeEntryDto,
  type KnowledgePreviewDto,
  type WorkspaceSummaryDto,
} from '@repix/contracts';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import { AiExecutionError, type AiGenerateResult } from '../ai/ai-provider.port.js';
import { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import { KnowledgeService } from '../knowledge/knowledge.service.js';
import { AssistantThreadsService } from './assistant-threads.service.js';
import { WorkspaceKnowledgeChatService } from './workspace-knowledge-chat.service.js';

const WORKSPACE: WorkspaceSummaryDto = {
  id: 'ws-1',
  name: 'Nile Dental',
  slug: 'nile-dental',
  defaultLanguage: LanguageCode.Arabic,
  timezone: 'Africa/Cairo',
  role: TenantRole.Owner,
};

function makeServiceEntry(): KnowledgeEntryDto {
  return {
    id: 'kb-1',
    type: KnowledgeEntryType.Service,
    state: KnowledgeEntryState.Approved,
    version: 1,
    content: {
      name: 'Teeth Whitening',
      description: 'In-clinic 45-minute whitening session',
      group: 'Cosmetic',
      durationMinutes: 45,
      price: { kind: 'fixed', amountMinor: 250000 },
    },
    pendingContent: null,
    closureStatus: null,
    branchName: null,
    createdByName: 'Owner',
    updatedByName: 'Owner',
    approvedByName: 'Owner',
    pendingByName: null,
    createdAt: '2026-11-21T00:00:00.000Z',
    updatedAt: '2026-11-21T00:00:00.000Z',
    approvedAt: '2026-11-21T00:00:00.000Z',
    pendingAt: null,
  };
}

async function buildService(overrides: {
  previewResult: KnowledgePreviewDto;
  generateImpl?: () => Promise<AiGenerateResult>;
}) {
  const generate = vi.fn<() => Promise<AiGenerateResult>>(overrides.generateImpl);
  const moduleRef = await Test.createTestingModule({
    providers: [
      WorkspaceKnowledgeChatService,
      {
        provide: PrismaService,
        useValue: {
          businessProfile: { findUnique: vi.fn<() => Promise<null>>().mockResolvedValue(null) },
          knowledgeEntry: { findMany: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]) },
        },
      },
      {
        provide: KnowledgeSearchService,
        useValue: {
          preview: vi
            .fn<() => Promise<KnowledgePreviewDto>>()
            .mockResolvedValue(overrides.previewResult),
        },
      },
      {
        provide: KnowledgeService,
        useValue: { toDto: vi.fn<() => KnowledgeEntryDto>() },
      },
      {
        provide: AiExecutionService,
        useValue: { generate },
      },
      {
        provide: AssistantThreadsService,
        useValue: {
          ensureThread: vi.fn<() => Promise<{ id: string; title: string }>>().mockResolvedValue({
            id: 'thread-1',
            title: 'Test thread',
          }),
          persistTurn: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
        },
      },
    ],
  }).compile();

  return { service: moduleRef.get(WorkspaceKnowledgeChatService), generate };
}

describe('WorkspaceKnowledgeChatService', () => {
  it('returns helpful onboarding guidance without calling AI when workspace has zero approved knowledge or profile', async () => {
    const { service, generate } = await buildService({
      previewResult: { terms: ['price'], matches: [], closures: [] },
    });

    const res = await service.chat(WORKSPACE, 'user-1', {
      message: 'كم سعر التبييض؟',
      locale: 'ar',
    });

    expect(res.grounded).toBe(false);
    expect(res.citations).toEqual([]);
    expect(res.provider).toBeNull();
    expect(res.reply).toContain('قاعدة المعرفة');
    expect(res.actions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: '/app/knowledge' }),
        expect.objectContaining({ to: '/app/settings/business' }),
        expect.objectContaining({ to: '/app/copilot' }),
      ]),
    );
    expect(generate).not.toHaveBeenCalled();
  });

  it('answers strictly grounded in approved knowledge entries and returns citations', async () => {
    const entry = makeServiceEntry();
    const { service } = await buildService({
      previewResult: {
        terms: ['whitening'],
        matches: [{ entry, matchedTerms: ['whitening'] }],
        closures: [],
      },
      generateImpl: () =>
        Promise.resolve({
          text: 'Teeth Whitening costs 2500 EGP.',
          toolCalls: [],
          finishReason: 'stop',
          usage: {
            promptTokens: 40,
            completionTokens: 12,
            totalTokens: 52,
            estimatedCostMicroUsd: 5,
          },
          provider: AiProviderId.Gemini,
          model: 'gemini-2.5-flash',
          mode: AiConfigMode.Managed,
          latencyMs: 120,
        }),
    });

    const res = await service.chat(WORKSPACE, 'user-1', {
      message: 'How much is whitening?',
      locale: 'en',
    });

    expect(res.grounded).toBe(true);
    expect(res.reply).toBe('Teeth Whitening costs 2500 EGP.');
    expect(res.provider).toBe(AiProviderId.Gemini);
    expect(res.citations).toEqual([
      { id: 'kb-1', title: 'Teeth Whitening', type: KnowledgeEntryType.Service },
    ]);
  });

  it('maps AiExecutionError to 503 ServiceUnavailableException cleanly', async () => {
    const entry = makeServiceEntry();
    const { service } = await buildService({
      previewResult: {
        terms: ['whitening'],
        matches: [{ entry, matchedTerms: ['whitening'] }],
        closures: [],
      },
      generateImpl: () =>
        Promise.reject(
          new AiExecutionError(
            AiUsageOutcome.ProviderNotConfigured,
            'AI_PROVIDER_NOT_CONFIGURED',
            'No AI provider configured',
          ),
        ),
    });

    await expect(
      service.chat(WORKSPACE, 'user-1', { message: 'How much is whitening?', locale: 'en' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
