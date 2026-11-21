import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  AiFeatureSource,
  type KnowledgeEntryDto,
  type ServicePrice,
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

const FALLBACK_ENTRIES_LIMIT = 8;
const MAX_HISTORY_TURNS = 10;

interface ProfileSummaryRow {
  category: string | null;
  categoryCustomLabel: string | null;
  description: string | null;
  publicPhone: string | null;
  businessEmail: string | null;
  website: string | null;
  governorateCity: string | null;
  streetAddress: string | null;
}

function formatPrice(price: ServicePrice): string {
  switch (price.kind) {
    case 'fixed':
      return `${String(price.amountMinor / 100)} EGP`;
    case 'from':
      return `from ${String(price.amountMinor / 100)} EGP`;
    case 'range':
      return `${String(price.minMinor / 100)}–${String(price.maxMinor / 100)} EGP`;
    case 'on_request':
      return 'price on request';
    default:
      return 'price on request';
  }
}

function entryTitle(entry: KnowledgeEntryDto): string {
  switch (entry.type) {
    case 'service':
      return entry.content.name;
    case 'faq':
      return entry.content.question;
    case 'policy':
      return entry.content.title;
    case 'branch':
      return entry.content.name;
    case 'closure':
      return entry.content.title;
    default:
      return '';
  }
}

function formatEntryForPrompt(entry: KnowledgeEntryDto): string {
  switch (entry.type) {
    case 'service': {
      const desc = entry.content.description ? ` — ${entry.content.description}` : '';
      return `[Service] ${entry.content.name} (${formatPrice(entry.content.price)})${desc}`;
    }
    case 'faq':
      return `[FAQ] Q: ${entry.content.question}\nA: ${entry.content.answer}`;
    case 'policy':
      return `[Policy: ${entry.content.kind}] ${entry.content.title}: ${entry.content.body}`;
    case 'branch': {
      const details = [entry.content.area, entry.content.streetAddress, entry.content.phone]
        .filter(Boolean)
        .join(' | ');
      return `[Branch] ${entry.content.name}: ${details}`;
    }
    case 'closure': {
      const scope = entry.branchName ? ` (${entry.branchName})` : ' (all branches)';
      return `[Closure] ${entry.content.title}${scope}: ${entry.content.startsOn} to ${entry.content.endsOn}`;
    }
    default:
      return '';
  }
}

function buildProfileBlock(
  workspaceName: string,
  profile: ProfileSummaryRow | null,
): string | null {
  if (!profile) {
    return null;
  }
  const lines = [
    profile.description ? `Description: ${profile.description}` : null,
    profile.categoryCustomLabel || profile.category
      ? `Category: ${profile.categoryCustomLabel ?? profile.category}`
      : null,
    profile.governorateCity || profile.streetAddress
      ? `Address: ${[profile.governorateCity, profile.streetAddress].filter(Boolean).join(', ')}`
      : null,
    profile.publicPhone ? `Phone: ${profile.publicPhone}` : null,
    profile.businessEmail ? `Email: ${profile.businessEmail}` : null,
    profile.website ? `Website: ${profile.website}` : null,
  ].filter((line): line is string => line !== null);

  if (lines.length === 0) {
    return null;
  }
  return `Business Profile (${workspaceName}):\n${lines.join('\n')}`;
}

function buildEmptyKnowledgeReply(workspaceName: string, locale: 'ar' | 'en'): string {
  if (locale === 'ar') {
    return `مرحباً! لا توجد بعد عناصر معتمدة في قاعدة المعرفة أو تفاصيل في ملف النشاط لمساحة عمل "${workspaceName}".\n\nابدأ بخطوة سريعة:\n- أضف خدماتك أو سياساتك أو الأسئلة الشائعة واعتمدها من **قاعدة المعرفة**.\n- أو اربط نظام الـ CRM الخاص بك من **المساعد والأكشنز** لتنفيذ المهام مباشرة.`;
  }
  return `Hello! "${workspaceName}" does not have any approved Knowledge Base entries or business profile details yet.\n\nQuick next steps:\n- Add and approve your services, policies, or FAQs in **Knowledge Base** so I can answer accurately with citations.\n- Or connect your CRM in **Copilot & Actions** to query records and run approved actions.`;
}

@Injectable()
export class WorkspaceKnowledgeChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledgeService: KnowledgeService,
    private readonly knowledgeSearch: KnowledgeSearchService,
    private readonly aiExecution: AiExecutionService,
  ) {}

  async chat(
    workspace: WorkspaceSummaryDto,
    actorUserId: string,
    input: WorkspaceKnowledgeChatInput,
  ): Promise<WorkspaceKnowledgeChatResponseDto> {
    const locale: 'ar' | 'en' = input.locale ?? (workspace.defaultLanguage === 'en' ? 'en' : 'ar');
    const message = input.message.trim();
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
      return {
        reply: buildEmptyKnowledgeReply(workspace.name, locale),
        citations: [],
        grounded: false,
        provider: null,
        model: null,
      };
    }

    const citations: WorkspaceKnowledgeCitationDto[] = entries.map((entry) => ({
      id: entry.id,
      title: entryTitle(entry),
      type: entry.type,
    }));
    if (profileBlock) {
      citations.push({
        id: 'business-profile',
        title: workspace.name,
        type: 'profile',
      });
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

    const historyMessages: AiChatMessage[] = (input.history ?? [])
      .slice(-MAX_HISTORY_TURNS)
      .map((turn) => ({ role: turn.role, content: turn.content }));

    try {
      const result = await this.aiExecution.generate({
        tenantId: workspace.id,
        featureSource: AiFeatureSource.Copilot,
        actorUserId,
        temperature: 0.2,
        maxOutputTokens: 700,
        messages: [
          { role: 'system', content: systemPrompt },
          ...historyMessages,
          { role: 'user', content: message },
        ],
      });

      return {
        reply: result.text.trim(),
        citations,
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
