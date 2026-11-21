import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  ActionRiskTier,
  AuthErrorCode,
  CopilotRunStatus,
  ExecutionMode,
  type CopilotPageContextDto,
  type CopilotSseEvent,
  type SubmitLocalFetchResultInput,
} from '@repix/contracts';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { AiChatMessage } from '../ai/ai-provider.port.js';
import type { VerifiedCopilotContext } from './copilot-identity.service.js';
import { asRecord, SESSION_TTL_MS, toPrismaJson } from './copilot-prompt-helpers.js';

export function parseSavedMessages(raw: unknown): AiChatMessage[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const messages: AiChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const rec = Object.fromEntries(Object.entries(item));
    const role = rec.role;
    const content = typeof rec.content === 'string' ? rec.content : '';
    if (role === 'system' || role === 'user') {
      messages.push({ role, content });
    } else if (role === 'assistant') {
      const calls = Array.isArray(rec.toolCalls)
        ? rec.toolCalls
            .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
            .map((c) => ({
              id: typeof c.id === 'string' ? c.id : '',
              name: typeof c.name === 'string' ? c.name : '',
              arguments: asRecord(c.arguments),
            }))
            .filter((c) => c.id.length > 0 && c.name.length > 0)
        : undefined;
      messages.push({
        role: 'assistant',
        content,
        ...(calls?.length ? { toolCalls: calls } : {}),
      });
    } else if (
      role === 'tool' &&
      typeof rec.toolCallId === 'string' &&
      typeof rec.toolName === 'string'
    ) {
      messages.push({
        role: 'tool',
        toolCallId: rec.toolCallId,
        toolName: rec.toolName,
        content,
      });
    }
  }
  return messages;
}

export async function supersedePendingConfirmations(
  prisma: PrismaService,
  tenantId: string,
  sessionId: string,
): Promise<void> {
  const pendingRuns = await prisma.copilotRun.findMany({
    where: { tenantId, sessionId, status: CopilotRunStatus.AwaitingConfirmation },
    select: { id: true },
  });
  if (pendingRuns.length === 0) {
    return;
  }
  const runIds = pendingRuns.map((r) => r.id);
  await prisma.actionExecution.updateMany({
    where: {
      tenantId,
      runId: { in: runIds },
      status: CopilotRunStatus.AwaitingConfirmation,
    },
    data: {
      status: CopilotRunStatus.Cancelled,
      errorMessage: 'Superseded by a new user message',
    },
  });
  await prisma.copilotRun.updateMany({
    where: { id: { in: runIds }, tenantId },
    data: { status: CopilotRunStatus.Cancelled },
  });
}

export async function loadRecentSessionMessages(
  prisma: PrismaService,
  tenantId: string,
  sessionId: string,
): Promise<AiChatMessage[]> {
  const latestRun = await prisma.copilotRun.findFirst({
    where: { tenantId, sessionId },
    orderBy: { createdAt: 'desc' },
    select: { messagesJson: true, status: true, decisionSummary: true },
  });
  if (!latestRun) {
    return [];
  }
  const raw = parseSavedMessages(latestRun.messagesJson).filter((m) => m.role !== 'system');
  const sanitized: AiChatMessage[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const msg = raw[i];
    if (!msg) {
      continue;
    }
    if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      const next = raw[i + 1];
      if (next?.role === 'tool') {
        sanitized.push(msg);
      } else if (msg.content.trim().length > 0) {
        sanitized.push({ role: 'assistant', content: msg.content });
      }
      continue;
    }
    if (msg.role === 'tool') {
      const prev = sanitized.at(-1);
      if (prev?.role === 'assistant' && prev.toolCalls && prev.toolCalls.length > 0) {
        sanitized.push(msg);
      }
      continue;
    }
    sanitized.push(msg);
  }

  const recent = sanitized.slice(-10);
  while (recent[0]?.role === 'tool') {
    recent.shift();
  }
  if (recent.at(-1)?.role === 'user') {
    const summary = latestRun.decisionSummary?.trim();
    recent.push({
      role: 'assistant',
      content: summary
        ? `Previous turn (${summary}) was skipped/closed by the user without execution. Focus strictly on the user's new request.`
        : "Previous turn was skipped/closed without execution. Focus strictly on the user's new request.",
    });
  }
  return recent;
}

export async function resolveOrCreateCopilotSession(
  prisma: PrismaService,
  ctx: VerifiedCopilotContext,
  sessionId: string | undefined,
  locale: 'ar' | 'en',
  pageContext?: CopilotPageContextDto,
) {
  if (sessionId) {
    const existing = await prisma.copilotSession.findFirst({
      where: {
        id: sessionId,
        tenantId: ctx.tenantId,
        systemId: ctx.system.id,
        externalUserId: ctx.actor.externalUserId,
      },
    });
    if (existing) {
      return existing;
    }
  }
  return prisma.copilotSession.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.system.id,
      externalUserId: ctx.actor.externalUserId,
      externalUserName: ctx.actorName,
      externalUserRoles: ctx.actor.roles,
      locale,
      lastContextJson: pageContext ? toPrismaJson(pageContext) : Prisma.DbNull,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });
}

function buildLocalFetchOutcomeText(
  isArabic: boolean,
  actionLabel: string,
  ok: boolean,
  errorMessage?: string | null,
): string {
  if (ok) {
    return isArabic ? `تم تنفيذ «${actionLabel}» بنجاح.` : `Completed "${actionLabel}".`;
  }
  if (isArabic) {
    return errorMessage
      ? `تعذّر تنفيذ «${actionLabel}»: ${errorMessage}`
      : `تعذّر تنفيذ «${actionLabel}».`;
  }
  return errorMessage
    ? `Could not run "${actionLabel}": ${errorMessage}`
    : `Failed to run "${actionLabel}".`;
}

export async function processLocalFetchSubmission(
  prisma: PrismaService,
  ctx: VerifiedCopilotContext,
  executionId: string,
  input: SubmitLocalFetchResultInput,
): Promise<
  | { kind: 'resume_planner'; runId: string; locale: 'ar' | 'en'; resumedMessages: AiChatMessage[] }
  | { kind: 'completed'; event: CopilotSseEvent }
> {
  if (ctx.system.executionMode !== ExecutionMode.BrowserProxy) {
    throw new ForbiddenException({
      code: AuthErrorCode.InsufficientRole,
      message: 'Local fetch results are only accepted for browser_proxy systems',
    });
  }

  const execution = await prisma.actionExecution.findFirst({
    where: {
      id: executionId,
      tenantId: ctx.tenantId,
      systemId: ctx.system.id,
      requestedByExternalUserId: ctx.actor.externalUserId,
    },
    include: { action: true, run: true },
  });
  if (!execution) {
    throw new NotFoundException({
      code: AuthErrorCode.ActionDefinitionNotFound,
      message: 'Action execution not found',
    });
  }
  if (execution.status !== CopilotRunStatus.AwaitingLocalFetch) {
    throw new ConflictException({
      code: AuthErrorCode.ApprovalAlreadyDecided,
      message: 'Action execution is not awaiting a local fetch result',
    });
  }

  const nextStatus = input.ok ? CopilotRunStatus.Completed : CopilotRunStatus.Failed;
  await prisma.actionExecution.update({
    where: { id: execution.id },
    data: {
      status: nextStatus,
      httpStatus: input.httpStatus,
      redactedResponseJson:
        input.redactedData !== undefined && input.redactedData !== null
          ? toPrismaJson(input.redactedData)
          : Prisma.DbNull,
      errorMessage: input.errorMessage ?? null,
      executedAt: new Date(),
    },
  });

  const session = await prisma.copilotSession.findUnique({
    where: { id: execution.run.sessionId },
    select: { locale: true },
  });
  const locale: 'ar' | 'en' = session?.locale === 'en' ? 'en' : 'ar';
  const savedMessages = parseSavedMessages(execution.run.messagesJson);

  if (execution.action.riskTier === ActionRiskTier.Tier0Read && execution.run) {
    const lastAssistant = savedMessages.at(-1);
    const pendingCall =
      lastAssistant?.role === 'assistant' ? lastAssistant.toolCalls?.[0] : undefined;
    if (pendingCall) {
      const toolContent = input.ok
        ? JSON.stringify(input.redactedData ?? null)
        : JSON.stringify({ error: input.errorMessage ?? 'Local lookup failed' });
      return {
        kind: 'resume_planner',
        runId: execution.runId,
        locale,
        resumedMessages: [
          ...savedMessages,
          {
            role: 'tool',
            toolCallId: pendingCall.id,
            toolName: pendingCall.name,
            content: toolContent,
          },
        ],
      };
    }
  }

  const isArabic = locale !== 'en';
  const actionLabel = isArabic ? execution.action.displayNameAr : execution.action.displayNameEn;
  const outcomeText = buildLocalFetchOutcomeText(
    isArabic,
    actionLabel,
    input.ok,
    input.errorMessage,
  );

  await prisma.copilotRun.update({
    where: { id: execution.runId },
    data: {
      status: nextStatus,
      messagesJson: toPrismaJson([...savedMessages, { role: 'assistant', content: outcomeText }]),
    },
  });

  return {
    kind: 'completed',
    event: {
      event: 'run.completed',
      data: {
        runId: execution.runId,
        status: nextStatus,
        actionSlug: execution.action.slug,
        message: outcomeText,
        resultData: input.redactedData,
      },
    },
  };
}
