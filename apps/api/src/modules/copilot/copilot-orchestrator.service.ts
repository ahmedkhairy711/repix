import { randomUUID } from 'node:crypto';
import { Injectable, Optional } from '@nestjs/common';
import {
  AiFeatureSource,
  ApprovalRequestDto,
  ConfirmActionExecutionInput,
  CopilotPageContextDto,
  CopilotRunStatus,
  CopilotSseEvent,
  PolicyDecisionOutcome,
  StartCopilotRunInput,
  SubmitLocalFetchResultInput,
  WidgetApprovalsAuthInput,
  WidgetDecideApprovalInput,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { ActionDefinitionsService } from '../action-catalog/action-definitions.service.js';
import { BrowserProxyTransport } from '../action-executor/browser-proxy.transport.js';
import { applyServerBoundParams } from '../action-executor/execution-transport.port.js';
import { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import type { AiChatMessage } from '../ai/ai-provider.port.js';
import { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import { ApprovalsService } from '../policy-engine/approvals.service.js';
import { computePayloadHash } from '../policy-engine/canonical-hash.js';
import { evaluateActionPolicy } from '../policy-engine/policy-evaluator.js';
import { PolicyRulesService } from '../policy-engine/policy-rules.service.js';
import {
  runConfirmExecution,
  runDecideWidgetApproval,
  type CopilotExecutionDeps,
} from './copilot-execution-runner.js';
import { CopilotIdentityService, type VerifiedCopilotContext } from './copilot-identity.service.js';
import {
  handleAutoExecuteStep,
  handleChoiceToolStep,
  handleFormFillToolStep,
  handleTier1ProposalStep,
  handleTier2ApprovalStep,
  lookupKnowledgeForCopilot,
  preparePlannerToolsAndActions,
  type PlannerStepDeps,
} from './copilot-planner-steps.js';
import {
  buildCopilotSystemPrompt,
  BUILTIN_CHOICE_TOOL_SLUG,
  BUILTIN_FORM_FILL_TOOL_SLUG,
  BUILTIN_KNOWLEDGE_TOOL_SLUG,
  MAX_PLANNER_STEPS,
  toPrismaJson,
} from './copilot-prompt-helpers.js';
import {
  loadRecentSessionMessages,
  processLocalFetchSubmission,
  resolveOrCreateCopilotSession,
  supersedePendingConfirmations,
} from './copilot-session-store.js';

@Injectable()
export class CopilotOrchestratorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identityService: CopilotIdentityService,
    private readonly actionDefinitionsService: ActionDefinitionsService,
    private readonly policyRulesService: PolicyRulesService,
    private readonly approvalsService: ApprovalsService,
    private readonly aiExecutionService: AiExecutionService,
    private readonly safeHttpTransport: SafeHttpTransport,
    private readonly browserProxyTransport: BrowserProxyTransport,
    @Optional() private readonly knowledgeSearch?: KnowledgeSearchService,
  ) {}

  private get executionDeps(): CopilotExecutionDeps {
    return {
      prisma: this.prisma,
      actionDefinitionsService: this.actionDefinitionsService,
      policyRulesService: this.policyRulesService,
      approvalsService: this.approvalsService,
      safeHttpTransport: this.safeHttpTransport,
      browserProxyTransport: this.browserProxyTransport,
    };
  }

  private get plannerDeps(): PlannerStepDeps {
    return {
      prisma: this.prisma,
      approvalsService: this.approvalsService,
      safeHttpTransport: this.safeHttpTransport,
      browserProxyTransport: this.browserProxyTransport,
      knowledgeSearch: this.knowledgeSearch,
    };
  }

  async *streamRun(
    input: StartCopilotRunInput,
    requestOrigin?: string,
  ): AsyncIterable<CopilotSseEvent> {
    const ctx = await this.identityService.verifyContext({
      ...input,
      requestOrigin,
      allowBrowserSessionFallback: true,
    });
    const locale = input.locale ?? 'ar';

    const session = await resolveOrCreateCopilotSession(
      this.prisma,
      ctx,
      input.sessionId,
      locale,
      input.pageContext,
    );
    if (input.sessionId) {
      await supersedePendingConfirmations(this.prisma, ctx.tenantId, session.id);
    }
    const priorHistory = input.sessionId
      ? await loadRecentSessionMessages(this.prisma, ctx.tenantId, session.id)
      : [];
    const initialMessages: AiChatMessage[] = [
      { role: 'system', content: buildCopilotSystemPrompt(locale, input.pageContext) },
      ...priorHistory,
      { role: 'user', content: input.prompt.trim() },
    ];

    const run = await this.prisma.copilotRun.create({
      data: {
        tenantId: ctx.tenantId,
        sessionId: session.id,
        systemId: ctx.system.id,
        userPrompt: input.prompt.trim(),
        status: CopilotRunStatus.Running,
        messagesJson: toPrismaJson(initialMessages),
      },
    });

    yield { event: 'run.started', data: { runId: run.id, sessionId: session.id } };
    yield* this.continuePlannerLoop(ctx, run.id, initialMessages, locale, input.pageContext);
  }

  private async *continuePlannerLoop(
    ctx: VerifiedCopilotContext,
    runId: string,
    messages: AiChatMessage[],
    locale: 'ar' | 'en',
    pageContext?: CopilotPageContextDto,
  ): AsyncIterable<CopilotSseEvent> {
    const enabledActions = await this.actionDefinitionsService.listEnabledForRuntime(
      ctx.tenantId,
      ctx.system.id,
    );
    const { latestUserPrompt, actionBySlug, tools } = preparePlannerToolsAndActions({
      enabledActions,
      ctx,
      messages,
      pageContext,
      hasKnowledgeSearch: Boolean(this.knowledgeSearch),
    });

    const workingMessages = [...messages];

    for (let step = 0; step < MAX_PLANNER_STEPS; step += 1) {
      let aiResult;
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop
        aiResult = await this.aiExecutionService.generate({
          tenantId: ctx.tenantId,
          featureSource: AiFeatureSource.Copilot,
          messages: workingMessages,
          tools,
          temperature: 0.1,
        });
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'AI planning failed unexpectedly';
        // oxlint-disable-next-line eslint/no-await-in-loop
        await this.prisma.copilotRun.update({
          where: { id: runId },
          data: { status: CopilotRunStatus.Failed, decisionSummary: message.slice(0, 500) },
        });
        yield { event: 'run.error', data: { code: 'AI_PLANNING_FAILED', message } };
        return;
      }

      if (aiResult.toolCalls.length === 0) {
        workingMessages.push({ role: 'assistant', content: aiResult.text });
        // oxlint-disable-next-line eslint/no-await-in-loop
        await this.prisma.copilotRun.update({
          where: { id: runId },
          data: {
            status: CopilotRunStatus.Completed,
            messagesJson: toPrismaJson(workingMessages),
            decisionSummary: aiResult.text.slice(0, 500),
          },
        });
        if (aiResult.text.length > 0) {
          yield { event: 'run.message_delta', data: { delta: aiResult.text } };
        }
        yield {
          event: 'run.completed',
          data: { runId, status: CopilotRunStatus.Completed, message: aiResult.text },
        };
        return;
      }

      const firstCall = aiResult.toolCalls[0];
      if (!firstCall) {
        return;
      }

      if (firstCall.name === BUILTIN_CHOICE_TOOL_SLUG) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        yield await handleChoiceToolStep({
          prisma: this.prisma,
          runId,
          locale,
          call: firstCall,
          workingMessages,
        });
        return;
      }

      if (firstCall.name === BUILTIN_FORM_FILL_TOOL_SLUG) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        yield await handleFormFillToolStep({
          prisma: this.prisma,
          runId,
          locale,
          call: firstCall,
          pageContext,
          workingMessages,
        });
        return;
      }

      if (firstCall.name === BUILTIN_FORM_FILL_TOOL_SLUG) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        yield await handleFormFillToolStep({
          prisma: this.prisma,
          runId,
          locale,
          call: firstCall,
          pageContext,
          workingMessages,
        });
        return;
      }

      if (firstCall.name === BUILTIN_KNOWLEDGE_TOOL_SLUG && this.knowledgeSearch) {
        const queryStr =
          typeof firstCall.arguments.query === 'string' &&
          firstCall.arguments.query.trim().length > 0
            ? firstCall.arguments.query.trim()
            : latestUserPrompt;
        const displayName =
          locale === 'ar' ? 'البحث في قاعدة المعرفة المعتمدة' : 'Search Knowledge Base';
        yield {
          event: 'step.lookup',
          data: { actionSlug: BUILTIN_KNOWLEDGE_TOOL_SLUG, displayName, state: 'running' },
        };
        // oxlint-disable-next-line eslint/no-await-in-loop
        const kbOutput = await lookupKnowledgeForCopilot(
          this.prisma,
          this.knowledgeSearch,
          ctx.tenantId,
          queryStr,
        );
        yield {
          event: 'step.lookup',
          data: { actionSlug: BUILTIN_KNOWLEDGE_TOOL_SLUG, displayName, state: 'done' },
        };
        workingMessages.push({ role: 'assistant', content: aiResult.text, toolCalls: [firstCall] });
        workingMessages.push({
          role: 'tool',
          toolCallId: firstCall.id,
          toolName: firstCall.name,
          content: kbOutput,
        });
        continue;
      }

      const action = actionBySlug.get(firstCall.name);
      if (!action) {
        yield {
          event: 'run.error',
          data: { code: 'ACTION_NOT_PERMITTED', message: 'Requested action is not authorized' },
        };
        return;
      }

      const resolvedParams = applyServerBoundParams(
        firstCall.arguments,
        action.serverBoundParamsJson,
        ctx.actor,
      );
      // oxlint-disable-next-line eslint/no-await-in-loop
      const rules = await this.policyRulesService.listForAction(ctx.tenantId, action.id);
      const decision = evaluateActionPolicy(action, rules, ctx.actor, resolvedParams);

      if (decision.outcome === PolicyDecisionOutcome.Deny) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        await this.prisma.copilotRun.update({
          where: { id: runId },
          data: { status: CopilotRunStatus.Failed, decisionSummary: decision.reason },
        });
        yield { event: 'run.error', data: { code: 'POLICY_DENIED', message: decision.reason } };
        return;
      }

      const executionId = randomUUID();
      const idempotencyKey = `exec_${executionId}`;
      const payloadHash = computePayloadHash(resolvedParams);

      if (decision.outcome === PolicyDecisionOutcome.AutoExecute) {
        const displayName = locale === 'ar' ? action.displayNameAr : action.displayNameEn;
        yield {
          event: 'step.lookup',
          data: { actionSlug: action.slug, displayName, state: 'running' },
        };
        // oxlint-disable-next-line eslint/no-await-in-loop
        const outcome = await handleAutoExecuteStep({
          deps: this.plannerDeps,
          ctx,
          runId,
          action,
          executionId,
          idempotencyKey,
          payloadHash,
          resolvedParams,
          assistantText: aiResult.text,
          toolCall: firstCall,
          workingMessages,
        });
        if (outcome.kind === 'local_fetch') {
          if (outcome.event) {
            yield outcome.event;
          }
          return;
        }
        yield {
          event: 'step.lookup',
          data: { actionSlug: action.slug, displayName, state: 'done' },
        };
        continue;
      }

      if (decision.outcome === PolicyDecisionOutcome.RequireUserConfirm) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        yield await handleTier1ProposalStep({
          prisma: this.prisma,
          ctx,
          runId,
          action,
          executionId,
          idempotencyKey,
          payloadHash,
          resolvedParams,
          workingMessages,
        });
        return;
      }

      // oxlint-disable-next-line eslint/no-await-in-loop
      yield await handleTier2ApprovalStep({
        deps: this.plannerDeps,
        ctx,
        runId,
        action,
        executionId,
        idempotencyKey,
        payloadHash,
        resolvedParams,
        approverRoles: decision.approverRoles,
        reason: decision.reason,
        workingMessages,
      });
      return;
    }

    await this.prisma.copilotRun.update({
      where: { id: runId },
      data: {
        status: CopilotRunStatus.Failed,
        decisionSummary: 'Exceeded maximum planner steps (5)',
      },
    });
    yield {
      event: 'run.error',
      data: { code: 'MAX_STEPS_EXCEEDED', message: 'Assistant reached maximum planning steps' },
    };
  }

  async confirmExecution(
    executionId: string,
    input: ConfirmActionExecutionInput,
    requestOrigin?: string,
  ): Promise<CopilotSseEvent> {
    const ctx = await this.identityService.verifyContext({
      ...input,
      requestOrigin,
      allowBrowserSessionFallback: true,
    });
    return runConfirmExecution(this.executionDeps, ctx, executionId, input);
  }

  async submitLocalFetchResult(
    executionId: string,
    input: SubmitLocalFetchResultInput,
    requestOrigin?: string,
  ): Promise<CopilotSseEvent> {
    const ctx = await this.identityService.verifyContext({
      ...input,
      requestOrigin,
      allowBrowserSessionFallback: true,
    });
    const outcome = await processLocalFetchSubmission(this.prisma, ctx, executionId, input);
    if (outcome.kind === 'resume_planner') {
      let finalEvent: CopilotSseEvent | null = null;
      for await (const evt of this.continuePlannerLoop(
        ctx,
        outcome.runId,
        outcome.resumedMessages,
        outcome.locale,
      )) {
        finalEvent = evt;
      }
      if (finalEvent) {
        return finalEvent;
      }
    }
    if (outcome.kind === 'completed') {
      return outcome.event;
    }
    return {
      event: 'run.completed',
      data: { runId: outcome.runId, status: CopilotRunStatus.Completed, message: '' },
    };
  }

  async listWidgetPendingApprovals(
    input: WidgetApprovalsAuthInput,
    requestOrigin?: string,
  ): Promise<ApprovalRequestDto[]> {
    const ctx = await this.identityService.verifyContext({ ...input, requestOrigin });
    return this.approvalsService.listPendingForExternalManager(
      ctx.tenantId,
      ctx.system.id,
      ctx.actor.externalUserId,
      ctx.actor.roles,
    );
  }

  async decideWidgetApproval(
    approvalId: string,
    input: WidgetDecideApprovalInput,
    requestOrigin?: string,
  ): Promise<{ approval: ApprovalRequestDto; executionEvent: CopilotSseEvent | null }> {
    const ctx = await this.identityService.verifyContext({ ...input, requestOrigin });
    return runDecideWidgetApproval(this.executionDeps, ctx, approvalId, input);
  }
}
