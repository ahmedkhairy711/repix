import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  AuthErrorCode,
  CopilotRunStatus,
  ExecutionMode,
  PolicyDecisionOutcome,
  type ActionDefinitionDto,
  type ApprovalRequestDto,
  type ConfirmActionExecutionInput,
  type CopilotSseEvent,
  type WidgetDecideApprovalInput,
} from '@repix/contracts';
import type { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { ActionDefinitionsService } from '../action-catalog/action-definitions.service.js';
import type { BrowserProxyTransport } from '../action-executor/browser-proxy.transport.js';
import { applyServerBoundParams } from '../action-executor/execution-transport.port.js';
import type { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import type { ApprovalsService } from '../policy-engine/approvals.service.js';
import { computePayloadHash, verifyConfirmationToken } from '../policy-engine/canonical-hash.js';
import { evaluateActionPolicy } from '../policy-engine/policy-evaluator.js';
import type { PolicyRulesService } from '../policy-engine/policy-rules.service.js';
import type { VerifiedCopilotContext } from './copilot-identity.service.js';
import { asRecord, toPrismaJson, toTargetAction } from './copilot-prompt-helpers.js';

export interface CopilotExecutionDeps {
  prisma: PrismaService;
  actionDefinitionsService: ActionDefinitionsService;
  policyRulesService: PolicyRulesService;
  approvalsService: ApprovalsService;
  safeHttpTransport: SafeHttpTransport;
  browserProxyTransport: BrowserProxyTransport;
}

export async function loadEnabledActionDto(
  actionDefinitionsService: ActionDefinitionsService,
  tenantId: string,
  systemId: string,
  actionId: string,
): Promise<ActionDefinitionDto> {
  const enabled = await actionDefinitionsService.listEnabledForRuntime(tenantId, systemId);
  const found = enabled.find((a) => a.id === actionId);
  if (!found) {
    throw new NotFoundException({
      code: AuthErrorCode.ActionDefinitionNotFound,
      message: 'Action definition is no longer enabled',
    });
  }
  return found;
}

export async function executeActionOnServer(
  deps: Pick<CopilotExecutionDeps, 'prisma' | 'safeHttpTransport'>,
  params: {
    ctx: VerifiedCopilotContext;
    executionId: string;
    runId: string;
    idempotencyKey: string;
    actionDto: ActionDefinitionDto;
    resolvedParams: Record<string, unknown>;
    paramsAlreadyBound?: boolean;
  },
): Promise<CopilotSseEvent> {
  const {
    ctx,
    executionId,
    runId,
    idempotencyKey,
    actionDto,
    resolvedParams,
    paramsAlreadyBound = false,
  } = params;

  const execResult = await deps.safeHttpTransport.execute({
    executionId,
    idempotencyKey,
    system: ctx.targetSystem,
    action: toTargetAction(actionDto),
    actor: ctx.actor,
    params: resolvedParams,
    paramsAlreadyBound,
  });

  const ok = execResult.kind === 'completed' && execResult.ok;
  const status = ok ? CopilotRunStatus.Completed : CopilotRunStatus.Failed;

  await deps.prisma.actionExecution.update({
    where: { id: executionId },
    data: {
      status,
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
  await deps.prisma.copilotRun.update({ where: { id: runId }, data: { status } });

  return {
    event: 'run.completed',
    data: {
      runId,
      status,
      actionSlug: actionDto.slug,
      message: ok
        ? `${actionDto.displayNameEn} succeeded.`
        : ((execResult.kind === 'completed' ? execResult.errorMessage : null) ??
          'Action execution failed'),
      resultData: execResult.kind === 'completed' ? execResult.redactedData : null,
    },
  };
}

export async function runConfirmExecution(
  deps: CopilotExecutionDeps,
  ctx: VerifiedCopilotContext,
  executionId: string,
  input: ConfirmActionExecutionInput,
): Promise<CopilotSseEvent> {
  const execution = await deps.prisma.actionExecution.findFirst({
    where: { id: executionId, tenantId: ctx.tenantId, systemId: ctx.system.id },
    include: { action: true },
  });
  if (!execution) {
    throw new NotFoundException({
      code: AuthErrorCode.ActionDefinitionNotFound,
      message: 'Action execution not found',
    });
  }
  if (execution.status !== CopilotRunStatus.AwaitingConfirmation) {
    throw new ConflictException({
      code: AuthErrorCode.ApprovalAlreadyDecided,
      message: 'Action execution is no longer awaiting confirmation',
    });
  }

  const tokenCheck = verifyConfirmationToken(
    input.confirmationToken,
    {
      tenantId: ctx.tenantId,
      executionId: execution.id,
      actorUserId: ctx.actor.externalUserId,
      payloadHash: execution.payloadHash,
    },
    ctx.signingSecret,
  );
  if (!tokenCheck.valid) {
    throw new BadRequestException({
      code: AuthErrorCode.ConfirmationTokenInvalid,
      message: `Confirmation token rejected (${tokenCheck.reason ?? 'invalid'})`,
    });
  }

  const actionDto = await loadEnabledActionDto(
    deps.actionDefinitionsService,
    ctx.tenantId,
    ctx.system.id,
    execution.actionId,
  );
  const baseParams = input.editedParams ?? asRecord(execution.resolvedParamsJson);
  const resolvedParams = applyServerBoundParams(
    baseParams,
    actionDto.serverBoundParamsJson,
    ctx.actor,
  );
  const rules = await deps.policyRulesService.listForAction(ctx.tenantId, actionDto.id);
  const decision = evaluateActionPolicy(actionDto, rules, ctx.actor, resolvedParams);

  if (decision.outcome === PolicyDecisionOutcome.Deny) {
    await deps.prisma.actionExecution.update({
      where: { id: execution.id },
      data: { status: CopilotRunStatus.Failed, errorMessage: decision.reason },
    });
    return { event: 'run.error', data: { code: 'POLICY_DENIED', message: decision.reason } };
  }

  if (decision.outcome === PolicyDecisionOutcome.RequireManagerApproval) {
    const nextHash = computePayloadHash(resolvedParams);
    await deps.prisma.actionExecution.update({
      where: { id: execution.id },
      data: {
        resolvedParamsJson: toPrismaJson(resolvedParams),
        payloadHash: nextHash,
        status: CopilotRunStatus.AwaitingApproval,
      },
    });
    const approval = await deps.approvalsService.createRequest({
      tenantId: ctx.tenantId,
      systemId: ctx.system.id,
      actionId: actionDto.id,
      executionId: execution.id,
      requestedByExternalUserId: ctx.actor.externalUserId,
      requestedByName: ctx.actorName,
      requiredApproverRoles: decision.approverRoles,
      summaryText: `${actionDto.displayNameEn} (${actionDto.displayNameAr}) — ${decision.reason}`,
      payloadHash: nextHash,
      redactedPayload: resolvedParams,
    });
    return { event: 'run.approval_pending', data: approval };
  }

  if (ctx.system.executionMode === ExecutionMode.BrowserProxy) {
    await deps.prisma.actionExecution.update({
      where: { id: execution.id },
      data: {
        resolvedParamsJson: toPrismaJson(resolvedParams),
        status: CopilotRunStatus.AwaitingLocalFetch,
      },
    });
    const localRes = deps.browserProxyTransport.prepareLocalInstruction(
      {
        executionId: execution.id,
        idempotencyKey: execution.idempotencyKey,
        system: ctx.targetSystem,
        action: toTargetAction(actionDto),
        actor: ctx.actor,
        params: resolvedParams,
      },
      ctx.signingSecret,
    );
    if (localRes.kind === 'local_fetch_required') {
      return { event: 'step.local_fetch', data: localRes.instruction };
    }
  }

  return executeActionOnServer(deps, {
    ctx,
    executionId: execution.id,
    runId: execution.runId,
    idempotencyKey: execution.idempotencyKey,
    actionDto,
    resolvedParams,
  });
}

export async function runDecideWidgetApproval(
  deps: CopilotExecutionDeps,
  ctx: VerifiedCopilotContext,
  approvalId: string,
  input: WidgetDecideApprovalInput,
): Promise<{ approval: ApprovalRequestDto; executionEvent: CopilotSseEvent | null }> {
  const approval = await deps.approvalsService.decide(
    ctx.tenantId,
    approvalId,
    {
      kind: 'external_manager',
      externalUserId: ctx.actor.externalUserId,
      externalRoles: ctx.actor.roles,
    },
    { decision: input.decision, reason: input.reason },
  );

  if (input.decision !== 'approve') {
    await deps.prisma.actionExecution.updateMany({
      where: { id: approval.executionId, tenantId: ctx.tenantId },
      data: { status: CopilotRunStatus.Cancelled, errorMessage: input.reason ?? 'Rejected' },
    });
    return { approval, executionEvent: null };
  }

  const execution = await deps.prisma.actionExecution.findFirst({
    where: { id: approval.executionId, tenantId: ctx.tenantId, systemId: ctx.system.id },
  });
  if (!execution) {
    return { approval, executionEvent: null };
  }

  const actionDto = await loadEnabledActionDto(
    deps.actionDefinitionsService,
    ctx.tenantId,
    ctx.system.id,
    execution.actionId,
  );
  const resolvedParams = asRecord(execution.resolvedParamsJson);
  if (computePayloadHash(resolvedParams) !== execution.payloadHash) {
    throw new ConflictException({
      code: AuthErrorCode.ConfirmationPayloadMismatch,
      message: 'Stored approval payload hash mismatch',
    });
  }

  if (ctx.system.executionMode === ExecutionMode.ServerActAs) {
    const execCtx: VerifiedCopilotContext = {
      ...ctx,
      actor: {
        ...ctx.actor,
        externalUserId: execution.requestedByExternalUserId,
        approvedByUserId: ctx.actor.externalUserId,
      },
    };
    const executionEvent = await executeActionOnServer(deps, {
      ctx: execCtx,
      executionId: execution.id,
      runId: execution.runId,
      idempotencyKey: execution.idempotencyKey,
      actionDto,
      resolvedParams,
      paramsAlreadyBound: true,
    });
    return { approval, executionEvent };
  }

  return { approval, executionEvent: null };
}
