import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AiFeatureSource,
  AiHandoffReason,
  AuthErrorCode,
  ConversationStatus,
  TenantRole,
} from '@repix/contracts';
import type {
  AiDraftSourceDto,
  KnowledgeEntryDto,
  ServicePrice,
  SuggestAiReplyResultDto,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import type { AiChatMessage } from '../ai/ai-provider.port.js';
import { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import {
  detectCustomerHandoffRequest,
  detectSensitiveOrMedicalTopic,
  extractLeadPhoneSignal,
} from './inbox-ai-policy.js';

const RECENT_MESSAGES_LIMIT = 12;
const HANDOFF_SENTINEL = '[[HANDOFF_REQUIRED]]';
const MAX_PROMPT_REPLY_TOKENS = 450;

function formatPiastresEgp(amountMinor: number): string {
  const major = amountMinor / 100;
  return Number.isInteger(major) ? `${String(major)} EGP` : `${major.toFixed(2)} EGP`;
}

function formatServicePrice(price: ServicePrice): string {
  if (price.kind === 'fixed') {
    return formatPiastresEgp(price.amountMinor);
  }
  if (price.kind === 'from') {
    return `from ${formatPiastresEgp(price.amountMinor)}`;
  }
  if (price.kind === 'range') {
    return `${formatPiastresEgp(price.minMinor)} – ${formatPiastresEgp(price.maxMinor)}`;
  }
  return 'price on request (confirm with team)';
}

function entryTitle(entry: KnowledgeEntryDto): string {
  if (entry.type === 'service' || entry.type === 'branch') {
    return entry.content.name;
  }
  if (entry.type === 'faq') {
    return entry.content.question;
  }
  return entry.content.title;
}

function formatEntryForPrompt(entry: KnowledgeEntryDto): string {
  if (entry.type === 'service') {
    const parts = [
      `[SERVICE] ${entry.content.name}`,
      `Price: ${formatServicePrice(entry.content.price)}`,
    ];
    if (entry.content.durationMinutes) {
      parts.push(`Duration: ${String(entry.content.durationMinutes)} minutes`);
    }
    if (entry.content.group) {
      parts.push(`Category: ${entry.content.group}`);
    }
    if (entry.content.description) {
      parts.push(`Details: ${entry.content.description}`);
    }
    return parts.join(' | ');
  }
  if (entry.type === 'faq') {
    return `[FAQ] Q: ${entry.content.question}\nA: ${entry.content.answer}`;
  }
  if (entry.type === 'policy') {
    return `[POLICY:${entry.content.kind}] ${entry.content.title}\n${entry.content.body}`;
  }
  if (entry.type === 'branch') {
    const parts = [`[BRANCH] ${entry.content.name} (${entry.content.area})`];
    if (entry.content.streetAddress) {
      parts.push(`Address: ${entry.content.streetAddress}`);
    }
    if (entry.content.phone) {
      parts.push(`Phone: ${entry.content.phone}`);
    }
    if (entry.content.mapLink) {
      parts.push(`Map: ${entry.content.mapLink}`);
    }
    return parts.join(' | ');
  }
  const scope = entry.branchName ? `Branch: ${entry.branchName}` : 'All branches';
  return `[CLOSURE] ${entry.content.title} (${scope}) from ${entry.content.startsOn} to ${entry.content.endsOn}`;
}

function buildGroundedSystemPrompt(
  businessName: string,
  defaultLanguage: string,
  entries: readonly KnowledgeEntryDto[],
): string {
  const knowledgeBlock = entries
    .map((entry, idx) => `${String(idx + 1)}. ${formatEntryForPrompt(entry)}`)
    .join('\n\n');

  return [
    `You are the grounded customer support draft assistant for "${businessName}".`,
    'Your job is to draft a short, polite, accurate WhatsApp/Messenger reply that a human agent can review and send.',
    '',
    'STRICT SAFETY & GROUNDING RULES (NEVER VIOLATE):',
    '1. Answer STRICTLY using the APPROVED KNOWLEDGE BASE FACTS below.',
    '2. NEVER invent, guess, or assume prices, discounts, appointment availability, working hours, policies, or medical/legal advice.',
    `3. If the approved facts below do NOT contain enough information to answer the customer's question accurately, reply with ONLY the exact token: ${HANDOFF_SENTINEL}`,
    `4. Match the customer's language (use natural Egyptian Arabic if the customer wrote in Arabic, or English if they wrote in English; fallback default language: ${defaultLanguage}).`,
    '5. Write plain conversational text suitable for WhatsApp/Messenger. Do not include markdown tables, code blocks, internal notes, or prefixes like "Suggested reply:".',
    '',
    'APPROVED KNOWLEDGE BASE FACTS:',
    knowledgeBlock,
  ].join('\n');
}

function buildSearchQuery(inboundTexts: readonly string[]): string {
  const latest = inboundTexts.at(-1)?.trim() ?? '';
  if (!latest) {
    return '';
  }
  const previous = inboundTexts.at(-2)?.trim() ?? '';
  // Combine with the previous customer message when the latest message is very short (e.g., "بكام؟").
  if (latest.length < 24 && previous) {
    return `${previous} ${latest}`.slice(0, 480);
  }
  return latest.slice(0, 480);
}

@Injectable()
export class InboxAiService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly knowledgeSearch: KnowledgeSearchService,
    private readonly aiExecution: AiExecutionService,
  ) {}

  async suggestReply(
    tenantId: string,
    actorUserId: string | null,
    conversationId: string,
    expectedVersion?: number,
  ): Promise<SuggestAiReplyResultDto> {
    const startedAt = Date.now();

    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      select: {
        id: true,
        status: true,
        version: true,
        tenant: {
          select: { name: true, timezone: true, defaultLanguage: true },
        },
      },
    });

    if (!conversation) {
      throw new NotFoundException({
        code: AuthErrorCode.ConversationNotFound,
        message: 'Conversation not found.',
      });
    }

    if (expectedVersion !== undefined && conversation.version !== expectedVersion) {
      throw new ConflictException({
        code: AuthErrorCode.ConversationVersionConflict,
        message: 'This conversation changed. Reload and try again.',
      });
    }

    const recentDescending = await this.prisma.message.findMany({
      where: { tenantId, conversationId },
      select: { direction: true, source: true, text: true },
      orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
      take: RECENT_MESSAGES_LIMIT,
    });
    const recentMessages = recentDescending.toReversed();
    const extractedPhone = extractLeadPhoneSignal(recentMessages);

    const handoffResult = (
      reason: AiHandoffReason,
      meta: { provider: string | null; model: string | null } = { provider: null, model: null },
    ): SuggestAiReplyResultDto => ({
      conversationId: conversation.id,
      conversationVersion: conversation.version,
      suggestedReply: null,
      grounded: false,
      handoffRecommended: true,
      handoffReason: reason,
      sources: [],
      extractedLeadSignals: { phone: extractedPhone },
      provider: meta.provider,
      model: meta.model,
      latencyMs: Date.now() - startedAt,
    });

    if (conversation.status === ConversationStatus.Closed) {
      return handoffResult(AiHandoffReason.ConversationClosed);
    }

    const inboundTexts = recentMessages
      .filter((msg) => msg.direction === 'inbound' && Boolean(msg.text?.trim()))
      .map((msg) => msg.text?.trim() ?? '');
    const latestCustomerText = inboundTexts.at(-1) ?? '';

    if (detectCustomerHandoffRequest(latestCustomerText)) {
      return handoffResult(AiHandoffReason.CustomerRequestedHuman);
    }

    if (detectSensitiveOrMedicalTopic(latestCustomerText)) {
      return handoffResult(AiHandoffReason.SensitiveOrMedical);
    }

    const query = buildSearchQuery(inboundTexts);
    if (!query) {
      return handoffResult(AiHandoffReason.NoGroundedKnowledge);
    }

    let preview;
    try {
      preview = await this.knowledgeSearch.preview(
        tenantId,
        { role: TenantRole.Agent, timezone: conversation.tenant.timezone },
        query,
      );
    } catch (error: unknown) {
      if (error instanceof BadRequestException) {
        return handoffResult(AiHandoffReason.NoGroundedKnowledge);
      }
      throw error;
    }

    // Deduplicate matched entries and active closures (only approved entries are returned by preview).
    const groundedById = new Map<string, KnowledgeEntryDto>();
    for (const match of preview.matches) {
      groundedById.set(match.entry.id, match.entry);
    }
    for (const closure of preview.closures) {
      groundedById.set(closure.id, closure);
    }
    const groundedEntries = [...groundedById.values()];

    // Fail-closed grounding (Constitution §3.6): never invoke the LLM when zero approved entries match.
    if (groundedEntries.length === 0) {
      return handoffResult(AiHandoffReason.NoGroundedKnowledge);
    }

    const sources: AiDraftSourceDto[] = groundedEntries.map((entry) => ({
      id: entry.id,
      type: entry.type,
      title: entryTitle(entry),
    }));

    const chatMessages: AiChatMessage[] = [
      {
        role: 'system',
        content: buildGroundedSystemPrompt(
          conversation.tenant.name,
          conversation.tenant.defaultLanguage,
          groundedEntries,
        ),
      },
      ...recentMessages
        .filter((msg) => Boolean(msg.text?.trim()))
        .map((msg): AiChatMessage => ({
          role: msg.direction === 'inbound' ? 'user' : 'assistant',
          content: msg.text?.trim() ?? '',
        })),
    ];

    const aiResult = await this.aiExecution.generate({
      tenantId,
      featureSource: AiFeatureSource.Messaging,
      ...(actorUserId ? { actorUserId } : {}),
      temperature: 0.1,
      maxOutputTokens: MAX_PROMPT_REPLY_TOKENS,
      messages: chatMessages,
    });

    // Re-check conversation state & version after LLM latency so stale drafts cannot fire post-handoff.
    const latestState = await this.prisma.conversation.findFirst({
      where: { id: conversationId, tenantId },
      select: { status: true, version: true },
    });
    if (
      !latestState ||
      latestState.status === ConversationStatus.Closed ||
      latestState.version !== conversation.version
    ) {
      throw new ConflictException({
        code: AuthErrorCode.ConversationVersionConflict,
        message: 'This conversation changed while drafting. Reload and try again.',
      });
    }

    const replyText = aiResult.text.trim();
    if (!replyText || replyText.includes(HANDOFF_SENTINEL)) {
      return handoffResult(AiHandoffReason.NoGroundedKnowledge, {
        provider: aiResult.provider,
        model: aiResult.model,
      });
    }

    return {
      conversationId: conversation.id,
      conversationVersion: latestState.version,
      suggestedReply: replyText,
      grounded: true,
      handoffRecommended: false,
      handoffReason: AiHandoffReason.None,
      sources,
      extractedLeadSignals: { phone: extractedPhone },
      provider: aiResult.provider,
      model: aiResult.model,
      latencyMs: Date.now() - startedAt,
    };
  }
}
