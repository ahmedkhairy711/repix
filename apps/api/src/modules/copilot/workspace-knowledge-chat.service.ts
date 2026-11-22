import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  AiFeatureSource,
  type KnowledgeChatStreamEvent,
  type KnowledgeEntryDto,
  type WorkspaceKnowledgeActionLinkDto,
  type WorkspaceKnowledgeChatInput,
  type WorkspaceKnowledgeChatResponseDto,
  type WorkspaceKnowledgeCitationDto,
  type WorkspaceSummaryDto,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import { AiExecutionError, type AiChatMessage } from '../ai/ai-provider.port.js';
import { todayIn } from '../knowledge/closure-status.js';
import { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import { knowledgeInclude, KnowledgeService } from '../knowledge/knowledge.service.js';
import { AssistantThreadsService } from './assistant-threads.service.js';
import { trySolveKnowledgeDeterministically } from './deterministic-knowledge-solver.js';
import {
  buildEmptyKnowledgeReply,
  buildProfileBlock,
  entryTitle,
  formatEntryForPrompt,
} from './workspace-knowledge-prompt.js';

const FALLBACK_ENTRIES_LIMIT = 8;
const MAX_HISTORY_TURNS = 10;

@Injectable()
export class WorkspaceKnowledgeChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledgeService: KnowledgeService,
    private readonly knowledgeSearch: KnowledgeSearchService,
    private readonly aiExecution: AiExecutionService,
    private readonly threads: AssistantThreadsService,
  ) {}

  async chat(
    workspace: WorkspaceSummaryDto,
    actorUserId: string,
    input: WorkspaceKnowledgeChatInput,
  ): Promise<WorkspaceKnowledgeChatResponseDto> {
    const locale: 'ar' | 'en' = input.locale ?? (workspace.defaultLanguage === 'en' ? 'en' : 'ar');
    const message = input.message.trim();
    const thread = await this.threads.ensureThread(
      workspace.id,
      actorUserId,
      input.threadId,
      message,
    );
    const prepared = await this.prepareContext(workspace, locale, message, input.history);

    if (prepared.kind === 'empty') {
      await this.threads.persistTurn({
        tenantId: workspace.id,
        threadId: thread.id,
        userMessage: message,
        assistantReply: prepared.reply,
        citations: [],
        actions: prepared.actions,
        grounded: false,
        provider: null,
        model: null,
      });
      return {
        threadId: thread.id,
        reply: prepared.reply,
        citations: [],
        actions: prepared.actions,
        grounded: false,
        provider: null,
        model: null,
      };
    }

    if (prepared.kind === 'solved') {
      await this.threads.persistTurn({
        tenantId: workspace.id,
        threadId: thread.id,
        userMessage: message,
        assistantReply: prepared.reply,
        citations: prepared.citations,
        grounded: true,
        provider: prepared.provider,
        model: prepared.model,
      });
      return {
        threadId: thread.id,
        reply: prepared.reply,
        citations: prepared.citations,
        grounded: true,
        provider: prepared.provider,
        model: prepared.model,
      };
    }

    try {
      const result = await this.aiExecution.generate({
        tenantId: workspace.id,
        featureSource: AiFeatureSource.Copilot,
        actorUserId,
        temperature: 0.2,
        maxOutputTokens: 700,
        messages: prepared.messages,
      });

      const reply = result.text.trim();
      await this.threads.persistTurn({
        tenantId: workspace.id,
        threadId: thread.id,
        userMessage: message,
        assistantReply: reply,
        citations: prepared.citations,
        grounded: true,
        provider: result.provider,
        model: result.model,
      });

      return {
        threadId: thread.id,
        reply,
        citations: prepared.citations,
        grounded: true,
        provider: result.provider,
        model: result.model,
      };
    } catch (err: unknown) {
      if (err instanceof AiExecutionError) {
        throw new ServiceUnavailableException({
          code: err.errorCode,
          message: err.message,
        });
      }
      throw err;
    }
  }

  async *streamChat(
    workspace: WorkspaceSummaryDto,
    actorUserId: string,
    input: WorkspaceKnowledgeChatInput,
  ): AsyncIterable<KnowledgeChatStreamEvent> {
    const locale: 'ar' | 'en' = input.locale ?? (workspace.defaultLanguage === 'en' ? 'en' : 'ar');
    const message = input.message.trim();
    const thread = await this.threads.ensureThread(
      workspace.id,
      actorUserId,
      input.threadId,
      message,
    );

    yield { event: 'thread.ready', data: { threadId: thread.id, title: thread.title } };

    const prepared = await this.prepareContext(workspace, locale, message, input.history);
    if (prepared.kind === 'empty') {
      await this.threads.persistTurn({
        tenantId: workspace.id,
        threadId: thread.id,
        userMessage: message,
        assistantReply: prepared.reply,
        citations: [],
        actions: prepared.actions,
        grounded: false,
        provider: null,
        model: null,
      });
      yield {
        event: 'message.completed',
        data: {
          threadId: thread.id,
          reply: prepared.reply,
          citations: [],
          actions: prepared.actions,
          grounded: false,
          provider: null,
          model: null,
        },
      };
      return;
    }

    if (prepared.kind === 'solved') {
      await this.threads.persistTurn({
        tenantId: workspace.id,
        threadId: thread.id,
        userMessage: message,
        assistantReply: prepared.reply,
        citations: prepared.citations,
        grounded: true,
        provider: prepared.provider,
        model: prepared.model,
      });
      yield { event: 'message.delta', data: { delta: prepared.reply } };
      yield {
        event: 'message.completed',
        data: {
          threadId: thread.id,
          reply: prepared.reply,
          citations: prepared.citations,
          grounded: true,
          provider: prepared.provider,
          model: prepared.model,
        },
      };
      return;
    }

    let fullText = '';
    let provider: string | null = null;
    let model: string | null = null;

    try {
      for await (const chunk of this.aiExecution.stream({
        tenantId: workspace.id,
        featureSource: AiFeatureSource.Copilot,
        actorUserId,
        temperature: 0.2,
        maxOutputTokens: 700,
        messages: prepared.messages,
      })) {
        if (chunk.type === 'text_delta') {
          fullText += chunk.delta;
          yield { event: 'message.delta', data: { delta: chunk.delta } };
        } else if (chunk.type === 'completed') {
          if (!fullText && chunk.result.text) {
            fullText = chunk.result.text;
          }
          provider = chunk.result.provider;
          model = chunk.result.model;
        }
      }
    } catch (err: unknown) {
      if (err instanceof AiExecutionError) {
        yield {
          event: 'message.error',
          data: { code: err.errorCode, message: err.message },
        };
        return;
      }
      throw err;
    }

    const reply = fullText.trim();
    await this.threads.persistTurn({
      tenantId: workspace.id,
      threadId: thread.id,
      userMessage: message,
      assistantReply: reply,
      citations: prepared.citations,
      grounded: true,
      provider,
      model,
    });

    yield {
      event: 'message.completed',
      data: {
        threadId: thread.id,
        reply,
        citations: prepared.citations,
        grounded: true,
        provider,
        model,
      },
    };
  }

  private async prepareContext(
    workspace: WorkspaceSummaryDto,
    locale: 'ar' | 'en',
    message: string,
    history: WorkspaceKnowledgeChatInput['history'],
  ): Promise<
    | { kind: 'empty'; reply: string; actions: WorkspaceKnowledgeActionLinkDto[] }
    | {
        kind: 'solved';
        reply: string;
        citations: WorkspaceKnowledgeCitationDto[];
        provider: string;
        model: string;
      }
    | { kind: 'grounded'; messages: AiChatMessage[]; citations: WorkspaceKnowledgeCitationDto[] }
  > {
    const viewer = { role: workspace.role, timezone: workspace.timezone };
    const [profile, entries] = await Promise.all([
      this.prisma.businessProfile.findUnique({
        where: { tenantId: workspace.id },
        select: {
          category: true,
          categoryCustomLabel: true,
          description: true,
          publicPhone: true,
          businessEmail: true,
          website: true,
          governorateCity: true,
          streetAddress: true,
        },
      }),
      this.resolveRelevantApprovedEntries(workspace.id, viewer, message),
    ]);

    const profileBlock = buildProfileBlock(workspace.name, profile);
    if (entries.length === 0 && !profileBlock) {
      const empty = buildEmptyKnowledgeReply(workspace.name, locale, message);
      return { kind: 'empty', reply: empty.reply, actions: empty.actions };
    }

    const solved = trySolveKnowledgeDeterministically({
      workspaceName: workspace.name,
      locale,
      message,
      entries,
      profileBlock,
    });
    if (solved) {
      return {
        kind: 'solved',
        reply: solved.reply,
        citations: solved.citations,
        provider: solved.provider,
        model: solved.model,
      };
    }

    const citations: WorkspaceKnowledgeCitationDto[] = entries.map((entry) => ({
      id: entry.id,
      title: entryTitle(entry),
      type: entry.type,
    }));
    if (profileBlock) {
      citations.push({ id: 'business-profile', title: workspace.name, type: 'profile' });
    }

    const contextSections: string[] = [];
    if (profileBlock) {
      contextSections.push(profileBlock);
    }
    if (entries.length > 0) {
      contextSections.push(
        `Approved Knowledge Base Entries:\n${entries.map(formatEntryForPrompt).join('\n\n')}`,
      );
    }

    const systemPrompt = [
      `You are Repix AI Assistant for the workspace "${workspace.name}".`,
      `Respond in ${locale === 'ar' ? 'Arabic' : 'English'} with concise, helpful, professional phrasing.`,
      'STRICT GROUNDING RULES:',
      '1. Answer ONLY using facts present in the Approved Knowledge Base Entries and Business Profile below.',
      '2. NEVER invent prices, discounts, availability, dates, policies, or medical/legal advice that are not explicitly stated below.',
      '3. If the answer is not covered by the provided workspace knowledge, politely say you do not have that approved information yet and suggest adding it in Knowledge Base.',
      '',
      contextSections.join('\n\n'),
    ].join('\n');

    const historyMessages: AiChatMessage[] = (history ?? [])
      .slice(-MAX_HISTORY_TURNS)
      .map((turn) => ({ role: turn.role, content: turn.content }));

    return {
      kind: 'grounded',
      citations,
      messages: [
        { role: 'system', content: systemPrompt },
        ...historyMessages,
        { role: 'user', content: message },
      ],
    };
  }

  private async resolveRelevantApprovedEntries(
    tenantId: string,
    viewer: { role: WorkspaceSummaryDto['role']; timezone: string },
    question: string,
  ): Promise<KnowledgeEntryDto[]> {
    try {
      const preview = await this.knowledgeSearch.preview(tenantId, viewer, question);
      const matched = preview.matches.map((match) => match.entry);
      const combined = [...matched];
      for (const closure of preview.closures) {
        if (!combined.some((item) => item.id === closure.id)) {
          combined.push(closure);
        }
      }
      if (combined.length > 0) {
        return combined;
      }
    } catch (err: unknown) {
      if (!(err instanceof BadRequestException)) {
        throw err;
      }
    }

    // Fallback: include up to 8 most recently updated approved entries for broad/greeting questions.
    const today = todayIn(viewer.timezone);
    const rows = await this.prisma.knowledgeEntry.findMany({
      where: {
        tenantId,
        state: 'approved',
        OR: [{ type: { not: 'closure' } }, { endsOn: { gte: new Date(`${today}T00:00:00Z`) } }],
      },
      include: knowledgeInclude,
      orderBy: [{ updatedAt: 'desc' }],
      take: FALLBACK_ENTRIES_LIMIT,
    });
    return rows.map((row) => this.knowledgeService.toDto(row, viewer, today));
  }
}
