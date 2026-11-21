import {
  ActionDefinitionDto,
  ActionExecutionAuditItemDto,
  ActionRiskTier,
  CopilotRunStatus,
  CreateActionDefinitionInput,
  DryRunActionInput,
  DryRunActionResultDto,
  LookupBindingDto,
  PolicyConditionDto,
  PolicyOperator,
  RequestFieldMappingDto,
  ServerBoundParamDto,
  SystemAuditSummaryDto,
  UpdateActionDefinitionInput,
} from '@repix/contracts';
import {
  Prisma,
  type ActionDefinition,
  type ActionPolicyRule,
} from '../../generated/prisma/client.js';
import {
  applyServerBoundParams,
  buildRequestParts,
} from '../action-executor/execution-transport.port.js';
import { redactActionResponse } from '../action-executor/output-redactor.js';
import { evaluateActionPolicy } from '../policy-engine/policy-evaluator.js';

function toPolicyOperator(raw: unknown): PolicyOperator | null {
  switch (raw) {
    case PolicyOperator.Eq:
    case PolicyOperator.Neq:
    case PolicyOperator.Gt:
    case PolicyOperator.Gte:
    case PolicyOperator.Lt:
    case PolicyOperator.Lte:
    case PolicyOperator.In:
    case PolicyOperator.NotIn:
      return raw;
    default:
      return null;
  }
}

export function asRecord(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return Object.fromEntries(Object.entries(val));
  }
  return { type: 'object', properties: {} };
}

export function parseDryRunConditions(raw: unknown): PolicyConditionDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: PolicyConditionDto[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    const op = toPolicyOperator(rec.operator);
    if (typeof rec.field === 'string' && op !== null) {
      const val = rec.value;
      if (
        typeof val === 'string' ||
        typeof val === 'number' ||
        typeof val === 'boolean' ||
        (Array.isArray(val) && val.every((v) => typeof v === 'string'))
      ) {
        out.push({ field: rec.field, operator: op, value: val });
      }
    }
  }
  return out;
}

export function toPrismaJsonValue(val: unknown): Prisma.InputJsonValue {
  if (
    val === null ||
    typeof val === 'string' ||
    typeof val === 'number' ||
    typeof val === 'boolean'
  ) {
    return val ?? '';
  }
  if (Array.isArray(val)) {
    return val.map((item) => (item === null ? null : toPrismaJsonValue(item)));
  }
  if (typeof val === 'object') {
    const obj: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v === undefined) {
        continue;
      }
      obj[k] = v === null ? null : toPrismaJsonValue(v);
    }
    return obj;
  }
  return {};
}

export function toNullableJsonInput(val: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull {
  if (val === null || val === undefined) {
    return Prisma.DbNull;
  }
  return toPrismaJsonValue(val);
}

function parseRequestMappings(val: unknown): RequestFieldMappingDto[] | null {
  if (!Array.isArray(val)) {
    return null;
  }
  const out: RequestFieldMappingDto[] = [];
  for (const item of val) {
    const rec = asRecord(item);
    const loc = rec.location;
    if (
      typeof rec.field === 'string' &&
      (loc === 'path' || loc === 'query' || loc === 'header' || loc === 'body')
    ) {
      out.push({
        field: rec.field,
        location: loc,
        ...(typeof rec.targetKey === 'string' ? { targetKey: rec.targetKey } : {}),
      });
    }
  }
  return out;
}

function parseServerBoundParams(val: unknown): ServerBoundParamDto[] | null {
  if (!Array.isArray(val)) {
    return null;
  }
  const out: ServerBoundParamDto[] = [];
  for (const item of val) {
    const rec = asRecord(item);
    const src = rec.source;
    const loc = rec.targetLocation;
    if (
      typeof rec.paramName === 'string' &&
      (src === 'user.sub' || src === 'user.email' || src === 'user.attributes') &&
      (loc === 'path' || loc === 'query' || loc === 'header' || loc === 'body')
    ) {
      out.push({
        paramName: rec.paramName,
        source: src,
        ...(typeof rec.attributeKey === 'string' ? { attributeKey: rec.attributeKey } : {}),
        targetLocation: loc,
      });
    }
  }
  return out;
}

function parseLookupBindings(val: unknown): LookupBindingDto[] | null {
  if (!Array.isArray(val)) {
    return null;
  }
  const out: LookupBindingDto[] = [];
  for (const item of val) {
    const rec = asRecord(item);
    if (
      typeof rec.paramName === 'string' &&
      typeof rec.lookupActionSlug === 'string' &&
      typeof rec.displayField === 'string' &&
      typeof rec.valueField === 'string'
    ) {
      out.push({
        paramName: rec.paramName,
        lookupActionSlug: rec.lookupActionSlug,
        displayField: rec.displayField,
        valueField: rec.valueField,
      });
    }
  }
  return out;
}

export function toActionDefinitionDto(row: ActionDefinition): ActionDefinitionDto {
  return {
    id: row.id,
    systemId: row.systemId,
    slug: row.slug,
    displayNameAr: row.displayNameAr,
    displayNameEn: row.displayNameEn,
    description: row.description,
    httpMethod: row.httpMethod,
    pathTemplate: row.pathTemplate,
    inputSchemaJson: asRecord(row.inputSchemaJson),
    requestMappingJson: parseRequestMappings(row.requestMappingJson),
    responseRootPath: row.responseRootPath,
    errorMessagePath: row.errorMessagePath,
    serverBoundParamsJson: parseServerBoundParams(row.serverBoundParamsJson),
    lookupBindingsJson: parseLookupBindings(row.lookupBindingsJson),
    outputAllowlist: row.outputAllowlist,
    riskTier: row.riskTier,
    requiredRoles: row.requiredRoles,
    requiredPermissions: row.requiredPermissions,
    isEnabled: row.isEnabled,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export interface ExecutionMetricRow {
  status: string;
  durationMs: number | null;
  action: { slug: string; displayNameAr: string; displayNameEn: string };
}

export interface RecentExecutionRow {
  id: string;
  requestedByExternalUserId: string;
  status: ActionExecutionAuditItemDto['status'];
  httpStatus: number | null;
  durationMs: number | null;
  errorMessage: string | null;
  createdAt: Date;
  executedAt: Date | null;
  action: {
    slug: string;
    displayNameAr: string;
    displayNameEn: string;
    riskTier: ActionExecutionAuditItemDto['riskTier'];
  };
}

export function buildSystemAuditSummary(
  allMetrics: ExecutionMetricRow[],
  recentRows: RecentExecutionRow[],
): SystemAuditSummaryDto {
  let completedCount = 0;
  let failedCount = 0;
  let awaitingApprovalCount = 0;
  let durationSum = 0;
  let durationCount = 0;
  const actionCounts = new Map<
    string,
    { actionSlug: string; displayNameAr: string; displayNameEn: string; count: number }
  >();

  for (const row of allMetrics) {
    if (row.status === CopilotRunStatus.Completed) {
      completedCount += 1;
    } else if (row.status === CopilotRunStatus.Failed) {
      failedCount += 1;
    } else if (row.status === CopilotRunStatus.AwaitingApproval) {
      awaitingApprovalCount += 1;
    }
    if (row.durationMs !== null) {
      durationSum += row.durationMs;
      durationCount += 1;
    }
    const existing = actionCounts.get(row.action.slug);
    if (existing) {
      existing.count += 1;
    } else {
      actionCounts.set(row.action.slug, {
        actionSlug: row.action.slug,
        displayNameAr: row.action.displayNameAr,
        displayNameEn: row.action.displayNameEn,
        count: 1,
      });
    }
  }

  const topActions = [...actionCounts.values()].toSorted((a, b) => b.count - a.count).slice(0, 5);
  const recentExecutions: ActionExecutionAuditItemDto[] = recentRows.map((row) => ({
    id: row.id,
    actionSlug: row.action.slug,
    actionDisplayNameAr: row.action.displayNameAr,
    actionDisplayNameEn: row.action.displayNameEn,
    riskTier: row.action.riskTier,
    requestedByExternalUserId: row.requestedByExternalUserId,
    status: row.status,
    httpStatus: row.httpStatus,
    durationMs: row.durationMs,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    executedAt: row.executedAt ? row.executedAt.toISOString() : null,
  }));

  return {
    totalExecutions: allMetrics.length,
    completedCount,
    failedCount,
    awaitingApprovalCount,
    avgDurationMs: durationCount > 0 ? Math.round(durationSum / durationCount) : null,
    topActions,
    recentExecutions,
  };
}

export function evaluateDryRunAction(
  row: ActionDefinition & { policyRules: ActionPolicyRule[] },
  input: DryRunActionInput,
): DryRunActionResultDto {
  const dto = toActionDefinitionDto(row);
  const simulatedActor = {
    externalUserId: 'dry_run_actor',
    email: 'dryrun@preview.local',
    roles: input.actorRoles ?? [],
    permissions: input.actorPermissions ?? [],
    attributes: { branch_id: 'preview_branch' },
  };

  const resolvedParams = applyServerBoundParams(
    input.sampleParams,
    dto.serverBoundParamsJson,
    simulatedActor,
  );
  const parts = buildRequestParts(
    dto.httpMethod,
    dto.pathTemplate,
    resolvedParams,
    dto.requestMappingJson,
    dto.serverBoundParamsJson,
  );

  const rules = row.policyRules.map((r) => ({
    id: r.id,
    actionId: r.actionId,
    name: r.name,
    conditions: parseDryRunConditions(r.conditionExprJson),
    effect: r.effect,
    approverRoles: r.approverRoles,
    priority: r.priority,
    isEnabled: r.isEnabled,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  }));

  const decision = evaluateActionPolicy(dto, rules, simulatedActor, resolvedParams);
  const redactedOutput =
    input.sampleResponse !== undefined
      ? redactActionResponse(input.sampleResponse, dto.outputAllowlist, dto.responseRootPath)
      : null;

  return {
    method: dto.httpMethod,
    resolvedPath: parts.resolvedPath,
    query: parts.query,
    headers: parts.headers,
    body: parts.body,
    policyOutcome: decision.outcome,
    policyReason: decision.reason,
    approverRoles: decision.approverRoles,
    redactedOutput,
  };
}

export function buildCreateActionData(params: {
  tenantId: string;
  systemId: string;
  slug: string;
  actorUserId: string;
  input: CreateActionDefinitionInput;
}): Prisma.ActionDefinitionUncheckedCreateInput {
  const { tenantId, systemId, slug, actorUserId, input } = params;
  const trimmedPath = input.pathTemplate.trim();
  return {
    tenantId,
    systemId,
    slug,
    displayNameAr: input.displayNameAr.trim(),
    displayNameEn: input.displayNameEn.trim(),
    description: input.description.trim(),
    httpMethod: input.httpMethod,
    pathTemplate: trimmedPath.startsWith('/') ? trimmedPath : `/${trimmedPath}`,
    inputSchemaJson: toPrismaJsonValue(input.inputSchemaJson),
    requestMappingJson: toNullableJsonInput(input.requestMappingJson),
    responseRootPath: input.responseRootPath?.trim() || null,
    errorMessagePath: input.errorMessagePath?.trim() || null,
    serverBoundParamsJson: toNullableJsonInput(input.serverBoundParamsJson),
    lookupBindingsJson: toNullableJsonInput(input.lookupBindingsJson),
    outputAllowlist: input.outputAllowlist ?? [],
    riskTier: input.riskTier ?? ActionRiskTier.Tier1WriteLow,
    requiredRoles: input.requiredRoles ?? [],
    requiredPermissions: input.requiredPermissions ?? [],
    isEnabled: input.isEnabled ?? false,
    updatedByUserId: actorUserId,
  };
}

export function buildUpdateActionData(
  existing: ActionDefinition,
  input: UpdateActionDefinitionInput,
  actorUserId: string,
): Prisma.ActionDefinitionUncheckedUpdateInput {
  const nextPath =
    input.pathTemplate !== undefined
      ? input.pathTemplate.trim().startsWith('/')
        ? input.pathTemplate.trim()
        : `/${input.pathTemplate.trim()}`
      : existing.pathTemplate;

  return {
    displayNameAr:
      input.displayNameAr !== undefined ? input.displayNameAr.trim() : existing.displayNameAr,
    displayNameEn:
      input.displayNameEn !== undefined ? input.displayNameEn.trim() : existing.displayNameEn,
    description: input.description !== undefined ? input.description.trim() : existing.description,
    httpMethod: input.httpMethod ?? existing.httpMethod,
    pathTemplate: nextPath,
    ...(input.inputSchemaJson !== undefined
      ? { inputSchemaJson: toPrismaJsonValue(input.inputSchemaJson) }
      : {}),
    ...(input.requestMappingJson !== undefined
      ? { requestMappingJson: toNullableJsonInput(input.requestMappingJson) }
      : {}),
    ...(input.responseRootPath !== undefined
      ? { responseRootPath: input.responseRootPath?.trim() || null }
      : {}),
    ...(input.errorMessagePath !== undefined
      ? { errorMessagePath: input.errorMessagePath?.trim() || null }
      : {}),
    ...(input.serverBoundParamsJson !== undefined
      ? { serverBoundParamsJson: toNullableJsonInput(input.serverBoundParamsJson) }
      : {}),
    ...(input.lookupBindingsJson !== undefined
      ? { lookupBindingsJson: toNullableJsonInput(input.lookupBindingsJson) }
      : {}),
    ...(input.outputAllowlist !== undefined ? { outputAllowlist: input.outputAllowlist } : {}),
    riskTier: input.riskTier ?? existing.riskTier,
    ...(input.requiredRoles !== undefined ? { requiredRoles: input.requiredRoles } : {}),
    ...(input.requiredPermissions !== undefined
      ? { requiredPermissions: input.requiredPermissions }
      : {}),
    isEnabled: input.isEnabled ?? existing.isEnabled,
    version: { increment: 1 },
    updatedByUserId: actorUserId,
  };
}
