import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  AssistantThreadDetailDto,
  AssistantThreadMessageDto,
  AssistantThreadSummaryDto,
  WorkspaceKnowledgeActionLinkDto,
  WorkspaceKnowledgeCitationDto,
} from '@repix/contracts';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';

const MAX_THREADS_RETURNED = 30;
const MAX_TITLE_LENGTH = 90;

function deriveThreadTitle(message: string): string {
  const singleLine = message.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= MAX_TITLE_LENGTH) {
    return singleLine || 'New conversation';
  }
  return `${singleLine.slice(0, MAX_TITLE_LENGTH - 1).trimEnd()}…`;
}

function isCitationType(value: string): value is WorkspaceKnowledgeCitationDto['type'] {
  return (
    value === 'service' ||
    value === 'faq' ||
    value === 'policy' ||
    value === 'branch' ||
    value === 'closure' ||
    value === 'profile'
  );
}

function parseCitations(raw: unknown): WorkspaceKnowledgeCitationDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: WorkspaceKnowledgeCitationDto[] = [];
  for (const item of raw) {
    if (
      typeof item === 'object' &&
      item !== null &&
      'id' in item &&
      'title' in item &&
      'type' in item &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      typeof item.type === 'string' &&
      isCitationType(item.type)
    ) {
      out.push({
        id: item.id,
        title: item.title,
        type: item.type,
      });
    }
  }
  return out;
}

function parseActions(raw: unknown): WorkspaceKnowledgeActionLinkDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: WorkspaceKnowledgeActionLinkDto[] = [];
  for (const item of raw) {
    if (
      typeof item === 'object' &&
      item !== null &&
      'label' in item &&
      'to' in item &&
      typeof item.label === 'string' &&
      typeof item.to === 'string'
    ) {
      const variant =
        'variant' in item && (item.variant === 'primary' || item.variant === 'outline')
          ? item.variant
          : undefined;
      out.push({
        label: item.label,
        to: item.to,
        ...(variant ? { variant } : {}),
      });
    }
  }
  return out;
}

function toSummary(row: {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}): AssistantThreadSummaryDto {
  return {
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface PersistAssistantTurnInput {
  tenantId: string;
  threadId: string;
  userMessage: string;
  assistantReply: string;
  citations: WorkspaceKnowledgeCitationDto[];
  actions?: WorkspaceKnowledgeActionLinkDto[];
  grounded: boolean;
  provider: string | null;
  model: string | null;
}

@Injectable()
export class AssistantThreadsService {
  constructor(private readonly prisma: PrismaService) {}

  async listThreads(tenantId: string, userId: string): Promise<AssistantThreadSummaryDto[]> {
    const rows = await this.prisma.assistantThread.findMany({
      where: { tenantId, userId },
      orderBy: [{ updatedAt: 'desc' }],
      take: MAX_THREADS_RETURNED,
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    });
    return rows.map(toSummary);
  }

  async getThread(
    tenantId: string,
    userId: string,
    threadId: string,
  ): Promise<AssistantThreadDetailDto> {
    const thread = await this.prisma.assistantThread.findFirst({
      where: { id: threadId, tenantId, userId },
      include: {
        messages: {
          orderBy: [{ createdAt: 'asc' }],
          take: 100,
        },
      },
    });
    if (!thread) {
      throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'Thread not found.' });
    }

    const messages: AssistantThreadMessageDto[] = thread.messages.map((msg) => ({
      id: msg.id,
      role: msg.role === 'user' ? 'user' : 'assistant',
      content: msg.content,
      citations: parseCitations(msg.citationsJson),
      actions: parseActions(msg.actionsJson),
      grounded: msg.grounded,
      createdAt: msg.createdAt.toISOString(),
    }));

    return {
      thread: toSummary(thread),
      messages,
    };
  }

  async deleteThread(tenantId: string, userId: string, threadId: string): Promise<void> {
    const deleted = await this.prisma.assistantThread.deleteMany({
      where: { id: threadId, tenantId, userId },
    });
    if (deleted.count === 0) {
      throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'Thread not found.' });
    }
  }

  async ensureThread(
    tenantId: string,
    userId: string,
    threadId: string | undefined,
    firstMessage: string,
  ): Promise<AssistantThreadSummaryDto> {
    if (threadId) {
      const existing = await this.prisma.assistantThread.findFirst({
        where: { id: threadId, tenantId, userId },
        select: { id: true, title: true, createdAt: true, updatedAt: true },
      });
      if (!existing) {
        throw new NotFoundException({ code: 'THREAD_NOT_FOUND', message: 'Thread not found.' });
      }
      return toSummary(existing);
    }

    const created = await this.prisma.assistantThread.create({
      data: {
        tenantId,
        userId,
        title: deriveThreadTitle(firstMessage),
      },
      select: { id: true, title: true, createdAt: true, updatedAt: true },
    });
    return toSummary(created);
  }

  async persistTurn(input: PersistAssistantTurnInput): Promise<void> {
    const citationsJson: Prisma.InputJsonArray = input.citations.map((c) => ({
      id: c.id,
      title: c.title,
      type: c.type,
    }));
    const actionsJson: Prisma.InputJsonArray = (input.actions ?? []).map((a) =>
      a.variant ? { label: a.label, to: a.to, variant: a.variant } : { label: a.label, to: a.to },
    );

    await this.prisma.$transaction([
      this.prisma.assistantMessage.create({
        data: {
          tenantId: input.tenantId,
          threadId: input.threadId,
          role: 'user',
          content: input.userMessage,
        },
      }),
      this.prisma.assistantMessage.create({
        data: {
          tenantId: input.tenantId,
          threadId: input.threadId,
          role: 'assistant',
          content: input.assistantReply,
          citationsJson,
          actionsJson,
          grounded: input.grounded,
          provider: input.provider,
          model: input.model,
        },
      }),
      this.prisma.assistantThread.update({
        where: { id: input.threadId },
        data: { updatedAt: new Date() },
      }),
    ]);
  }
}
