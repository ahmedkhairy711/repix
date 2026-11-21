import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ActionPolicyRuleDto,
  AuthErrorCode,
  CreateActionPolicyRuleInput,
  PolicyConditionDto,
  PolicyOperator,
} from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditOutcome, Prisma, type ActionPolicyRule } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';

function isValidOperator(op: unknown): op is PolicyOperator {
  return (
    op === PolicyOperator.Eq ||
    op === PolicyOperator.Neq ||
    op === PolicyOperator.Gt ||
    op === PolicyOperator.Gte ||
    op === PolicyOperator.Lt ||
    op === PolicyOperator.Lte ||
    op === PolicyOperator.In ||
    op === PolicyOperator.NotIn
  );
}

function parseConditions(raw: unknown): PolicyConditionDto[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: PolicyConditionDto[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const rec = Object.fromEntries(Object.entries(item));
    const field = rec.field;
    const op = rec.operator;
    const val = rec.value;
    if (typeof field !== 'string' || !isValidOperator(op)) {
      continue;
    }
    if (
      typeof val === 'string' ||
      typeof val === 'number' ||
      typeof val === 'boolean' ||
      (Array.isArray(val) && val.every((v) => typeof v === 'string'))
    ) {
      out.push({ field, operator: op, value: val });
    }
  }
  return out;
}

function serializeConditions(conditions: readonly PolicyConditionDto[]): Prisma.InputJsonValue {
  return conditions.map((c) => ({
    field: c.field,
    operator: c.operator,
    value: c.value,
  }));
}

export function toPolicyRuleDto(row: ActionPolicyRule): ActionPolicyRuleDto {
  return {
    id: row.id,
    actionId: row.actionId,
    name: row.name,
    conditions: parseConditions(row.conditionExprJson),
    effect: row.effect,
    approverRoles: row.approverRoles,
    priority: row.priority,
    isEnabled: row.isEnabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class PolicyRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listForAction(tenantId: string, actionId: string): Promise<ActionPolicyRuleDto[]> {
    const action = await this.prisma.actionDefinition.findFirst({
      where: { id: actionId, tenantId },
      select: { id: true },
    });
    if (!action) {
      throw new NotFoundException({
        code: AuthErrorCode.ActionDefinitionNotFound,
        message: 'Action definition not found',
      });
    }
    const rows = await this.prisma.actionPolicyRule.findMany({
      where: { tenantId, actionId },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => toPolicyRuleDto(row));
  }

  async create(
    tenantId: string,
    actionId: string,
    actorUserId: string,
    input: CreateActionPolicyRuleInput,
    requestId?: string | null,
  ): Promise<ActionPolicyRuleDto> {
    const action = await this.prisma.actionDefinition.findFirst({
      where: { id: actionId, tenantId },
      select: { id: true },
    });
    if (!action) {
      throw new NotFoundException({
        code: AuthErrorCode.ActionDefinitionNotFound,
        message: 'Action definition not found',
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.actionPolicyRule.create({
        data: {
          tenantId,
          actionId,
          name: input.name.trim(),
          conditionExprJson: serializeConditions(input.conditions),
          effect: input.effect,
          approverRoles: input.approverRoles ?? [],
          priority: input.priority ?? 100,
          isEnabled: input.isEnabled ?? true,
        },
      });
      await this.auditService.record(
        {
          action: AuditAction.PolicyRuleCreated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'action_policy_rule',
          targetId: row.id,
          requestId,
          metadata: { actionId, effect: row.effect, priority: row.priority },
        },
        tx,
      );
      return row;
    });

    return toPolicyRuleDto(created);
  }

  async remove(
    tenantId: string,
    actionId: string,
    ruleId: string,
    actorUserId: string,
    requestId?: string | null,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.actionPolicyRule.findFirst({
        where: { id: ruleId, actionId, tenantId },
      });
      if (!existing) {
        throw new NotFoundException({
          code: AuthErrorCode.PolicyRuleNotFound,
          message: 'Policy rule not found',
        });
      }
      await tx.actionPolicyRule.delete({ where: { id: existing.id } });
      await this.auditService.record(
        {
          action: AuditAction.PolicyRuleDeleted,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'action_policy_rule',
          targetId: existing.id,
          requestId,
          metadata: { actionId },
        },
        tx,
      );
    });
  }
}
