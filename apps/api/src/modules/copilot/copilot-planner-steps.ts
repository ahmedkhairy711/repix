import {
  ActionDefinitionDto,
  CopilotPageContextDto,
  CopilotRunStatus,
  CopilotSseEvent,
  ExecutionMode,
  TenantRole,
} from '@repix/contracts';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { BrowserProxyTransport } from '../action-executor/browser-proxy.transport.js';
import type { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import type { AiChatMessage, AiToolCall, AiToolDefinition } from '../ai/ai-provider.port.js';
import type { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import type { ApprovalsService } from '../policy-engine/approvals.service.js';
import { signConfirmationToken } from '../policy-engine/canonical-hash.js';
import { filterPermittedActions } from '../policy-engine/policy-evaluator.js';
import type { VerifiedCopilotContext } from './copilot-identity.service.js';
import {
  BUILTIN_CHOICE_TOOL_DEF,
  BUILTIN_KNOWLEDGE_TOOL_DEF,
  CONFIRMATION_TTL_MS,
  parseClarificationOptions,
  stripServerBoundParamsFromSchema,
  toPrismaJson,
  toTargetAction,
} from './copilot-prompt-helpers.js';
import { routePermittedActions } from './tool-router.js';

export function preparePlannerToolsAndActions(params: {
  enabledActions: ActionDefinitionDto[];
  ctx: VerifiedCopilotContext;
  messages: AiChatMessage[];
  pageContext?: CopilotPageContextDto;
  hasKnowledgeSearch: boolean;
}): {
  latestUserPrompt: string;
  actionBySlug: Map<string, ActionDefinitionDto>;
  tools: AiToolDefinition[];
} {
  const { enabledActions, ctx, messages, pageContext, hasKnowledgeSearch } = params;
  const permittedActions = filterPermittedActions(enabledActions, ctx.actor);
  const latestUserPrompt = messages.toReversed().find((m) => m.role === 'user')?.content ?? '';
  const recentToolNames = messages.flatMap((m) =>
    m.role === 'assistant' && m.toolCalls ? m.toolCalls.map((c) => c.name) : [],
  );
  const routedActions = routePermittedActions({
    permittedActions,
    prompt: latestUserPrompt,
    pageContext,
    recentToolNames,
  });
  const actionBySlug = new Map(routedActions.map((a) => [a.slug, a]));

  const tools: AiToolDefinition[] = routedActions.map((action) => ({
    name: action.slug,
    description: `${action.displayNameEn} (${action.displayNameAr}): ${action.description}`,
    inputSchema: stripServerBoundParamsFromSchema(action),
  }));
  if (hasKnowledgeSearch) {
    tools.push(BUILTIN_KNOWLEDGE_TOOL_DEF);
  }
  tools.push(BUILTIN_CHOICE_TOOL_DEF);

  return { latestUserPrompt, actionBySlug, tools };
}

export interface PlannerStepDeps {
  prisma: PrismaService;
  approvalsService: ApprovalsService;
  safeHttpTransport: SafeHttpTransport;
  browserProxyTransport: BrowserProxyTransport;
  knowledgeSearch?: KnowledgeSearchService;
}

export async function lookupKnowledgeForCopilot(
  prisma: PrismaService,
  knowledgeSearch: KnowledgeSearchService | undefined,
  tenantId: string,
  queryStr: string,
): Promise<string> {
  if (!knowledgeSearch) {
    return '[]';
  }
  try {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { timezone: true },
    });
    const preview = await knowledgeSearch.preview(
      tenantId,
      { role: TenantRole.Agent, timezone: tenant?.timezone ?? 'Africa/Cairo' },
      queryStr,
    );
    return JSON.stringify({
      matches: preview.matches.map((m) => m.entry),
      closures: preview.closures,
    });
  } catch {
    return JSON.stringify({ matches: [], upcomingClosures: [] });
  }
}

export async function handleChoiceToolStep(params: {
  prisma: PrismaService;
  runId: string;
  locale: 'ar' | 'en';
  call: AiToolCall;
  workingMessages: AiChatMessage[];
}): Promise<CopilotSseEvent> {
  const { prisma, runId, locale, call, workingMessages } = params;
  const question =
    typeof call.arguments.question === 'string' && call.arguments.question.trim().length > 0
      ? call.arguments.question.trim()
      : locale === 'ar'
        ? 'أي خيار تقصد؟'
        : 'Which option did you mean?';
  const options = parseClarificationOptions(call.arguments.options);
  const choiceSummary = options.length > 0 ? ` (${options.map((o) => o.label).join(' / ')})` : '';
  workingMessages.push({ role: 'assistant', content: `${question}${choiceSummary}` });
  await prisma.copilotRun.update({
    where: { id: runId },
    data: {
      status: CopilotRunStatus.NeedsClarification,
      messagesJson: toPrismaJson(workingMessages),
      decisionSummary: question.slice(0, 500),
    },
  });
  return {
    event: 'run.clarification',
    data: { runId, message: question, ...(options.length > 0 ? { options } : {}) },
  };
}

export async function handleAutoExecuteStep(params: {
  deps: PlannerStepDeps;
  ctx: VerifiedCopilotContext;
  runId: string;
  action: ActionDefinitionDto;
  executionId: string;
  idempotencyKey: string;
  payloadHash: string;
  resolvedParams: Record<string, unknown>;
  assistantText: string;
  toolCall: AiToolCall;
  workingMessages: AiChatMessage[];
}): Promise<{ kind: 'local_fetch'; event: CopilotSseEvent | null } | { kind: 'continue' }> {
  const {
    deps,
    ctx,
    runId,
    action,
    executionId,
    idempotencyKey,
    payloadHash,
    resolvedParams,
    assistantText,
    toolCall,
    workingMessages,
  } = params;

  if (ctx.system.executionMode === ExecutionMode.BrowserProxy) {
    workingMessages.push({ role: 'assistant', content: assistantText, toolCalls: [toolCall] });
    await deps.prisma.actionExecution.create({
      data: {
        id: executionId,
        tenantId: ctx.tenantId,
        systemId: ctx.system.id,
        runId,
        actionId: action.id,
        idempotencyKey,
        requestedByExternalUserId: ctx.actor.externalUserId,
        resolvedParamsJson: toPrismaJson(resolvedParams),
        payloadHash,
        status: CopilotRunStatus.AwaitingLocalFetch,
      },
    });
    await deps.prisma.copilotRun.update({
      where: { id: runId },
      data: {
        status: CopilotRunStatus.AwaitingLocalFetch,
        messagesJson: toPrismaJson(workingMessages),
      },
    });
    const localRes = deps.browserProxyTransport.prepareLocalInstruction(
      {
        executionId,
        idempotencyKey,
        system: ctx.targetSystem,
        action: toTargetAction(action),
        actor: ctx.actor,
        params: resolvedParams,
      },
      ctx.signingSecret,
    );
    return {
      kind: 'local_fetch',
      event:
        localRes.kind === 'local_fetch_required'
          ? { event: 'step.local_fetch', data: localRes.instruction }
          : null,
    };
  }

  const execResult = await deps.safeHttpTransport.execute({
    executionId,
    idempotencyKey,
    system: ctx.targetSystem,
    action: toTargetAction(action),
    actor: ctx.actor,
    params: resolvedParams,
  });
  const toolOutput =
    execResult.kind === 'completed'
      ? execResult.ok
        ? JSON.stringify(execResult.redactedData)
        : JSON.stringify({ error: execResult.errorMessage })
      : '{}';

  await deps.prisma.actionExecution.create({
    data: {
      id: executionId,
      tenantId: ctx.tenantId,
      systemId: ctx.system.id,
      runId,
      actionId: action.id,
      idempotencyKey,
      requestedByExternalUserId: ctx.actor.externalUserId,
      resolvedParamsJson: toPrismaJson(resolvedParams),
      payloadHash,
      status:
        execResult.kind === 'completed' && execResult.ok
          ? CopilotRunStatus.Completed
          : CopilotRunStatus.Failed,
      httpStatus: execResult.kind === 'completed' ? execResult.httpStatus : null,
      redactedResponseJson:
        execResult.kind === 'completed' && execResult.redactedData !== null
          ? toPrismaJson(execResult.redactedData)
          : Prisma.DbNull,
      errorMessage: execResult.kind === 'completed' ? execResult.errorMessage : null,
      durationMs: execResult.kind === 'completed' ? execResult.durationMs : null,
      executedAt: new Date(),
    },
  });

  workingMessages.push({ role: 'assistant', content: assistantText, toolCalls: [toolCall] });
  workingMessages.push({
    role: 'tool',
    toolCallId: toolCall.id,
    toolName: toolCall.name,
    content: toolOutput,
  });
  return { kind: 'continue' };
}

export async function handleTier1ProposalStep(params: {
  prisma: PrismaService;
  ctx: VerifiedCopilotContext;
  runId: string;
  action: ActionDefinitionDto;
  executionId: string;
  idempotencyKey: string;
  payloadHash: string;
  resolvedParams: Record<string, unknown>;
  workingMessages: AiChatMessage[];
}): Promise<CopilotSseEvent> {
  const {
    prisma,
    ctx,
    runId,
    action,
    executionId,
    idempotencyKey,
    payloadHash,
    resolvedParams,
    workingMessages,
  } = params;
  const expiresAtMs = Date.now() + CONFIRMATION_TTL_MS;
  const confirmationToken = signConfirmationToken(
    {
      tenantId: ctx.tenantId,
      executionId,
      actorUserId: ctx.actor.externalUserId,
      payloadHash,
      expiresAtMs,
    },
    ctx.signingSecret,
  );
  await prisma.actionExecution.create({
    data: {
      id: executionId,
      tenantId: ctx.tenantId,
      systemId: ctx.system.id,
      runId,
      actionId: action.id,
      idempotencyKey,
      requestedByExternalUserId: ctx.actor.externalUserId,
      resolvedParamsJson: toPrismaJson(resolvedParams),
      payloadHash,
      status: CopilotRunStatus.AwaitingConfirmation,
    },
  });
  workingMessages.push({
    role: 'assistant',
    content: `Proposed action "${action.displayNameEn}" (${action.slug}) with parameters ${JSON.stringify(resolvedParams)}. Awaiting user confirmation — not executed yet.`,
  });
  await prisma.copilotRun.update({
    where: { id: runId },
    data: {
      status: CopilotRunStatus.AwaitingConfirmation,
      messagesJson: toPrismaJson(workingMessages),
      decisionSummary: `Proposed Tier 1 action ${action.slug}`,
    },
  });
  return {
    event: 'run.action_proposed',
    data: {
      executionId,
      actionSlug: action.slug,
      displayNameAr: action.displayNameAr,
      displayNameEn: action.displayNameEn,
      riskTier: action.riskTier,
      previewParams: resolvedParams,
      previewSchema: stripServerBoundParamsFromSchema(action),
      confirmationToken,
      expiresAt: new Date(expiresAtMs).toISOString(),
    },
  };
}

export async function handleTier2ApprovalStep(params: {
  deps: PlannerStepDeps;
  ctx: VerifiedCopilotContext;
  runId: string;
  action: ActionDefinitionDto;
  executionId: string;
  idempotencyKey: string;
  payloadHash: string;
  resolvedParams: Record<string, unknown>;
  approverRoles: string[];
  reason: string;
  workingMessages: AiChatMessage[];
}): Promise<CopilotSseEvent> {
  const {
    deps,
    ctx,
    runId,
    action,
    executionId,
    idempotencyKey,
    payloadHash,
    resolvedParams,
    approverRoles,
    reason,
    workingMessages,
  } = params;
  await deps.prisma.actionExecution.create({
    data: {
      id: executionId,
      tenantId: ctx.tenantId,
      systemId: ctx.system.id,
      runId,
      actionId: action.id,
      idempotencyKey,
      requestedByExternalUserId: ctx.actor.externalUserId,
      resolvedParamsJson: toPrismaJson(resolvedParams),
      payloadHash,
      status: CopilotRunStatus.AwaitingApproval,
    },
  });
  const approval = await deps.approvalsService.createRequest({
    tenantId: ctx.tenantId,
    systemId: ctx.system.id,
    actionId: action.id,
    executionId,
    requestedByExternalUserId: ctx.actor.externalUserId,
    requestedByName: ctx.actorName,
    requiredApproverRoles: approverRoles,
    summaryText: `${action.displayNameEn} (${action.displayNameAr}) — ${reason}`,
    payloadHash,
    redactedPayload: resolvedParams,
  });
  workingMessages.push({
    role: 'assistant',
    content: `Escalated action "${action.displayNameEn}" (${action.slug}) for manager approval (${approval.id}). Not executed yet.`,
  });
  await deps.prisma.copilotRun.update({
    where: { id: runId },
    data: {
      status: CopilotRunStatus.AwaitingApproval,
      messagesJson: toPrismaJson(workingMessages),
      decisionSummary: `Escalated ${action.slug} to Tier 2 approval ${approval.id}`,
    },
  });
  return { event: 'run.approval_pending', data: approval };
}
