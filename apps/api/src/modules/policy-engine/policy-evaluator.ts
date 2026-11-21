import {
  ActionRiskTier,
  PolicyDecisionOutcome,
  PolicyOperator,
  PolicyRuleEffect,
  type ActionDefinitionDto,
  type ActionPolicyRuleDto,
  type PolicyConditionDto,
} from '@repix/contracts';
import type { ExecutionActorContext } from '../action-executor/execution-transport.port.js';
import { getByPath } from '../action-executor/output-redactor.js';

export interface PolicyEvaluationResult {
  outcome: PolicyDecisionOutcome;
  matchedRuleId: string | null;
  approverRoles: string[];
  reason: string;
}

export function actorMeetsActionRbac(
  action: Pick<ActionDefinitionDto, 'requiredRoles' | 'requiredPermissions'>,
  actor: Pick<ExecutionActorContext, 'roles' | 'permissions'>,
): boolean {
  if (action.requiredRoles.length > 0) {
    const hasRole = action.requiredRoles.some((req) => actor.roles.includes(req));
    if (!hasRole) {
      return false;
    }
  }
  if (action.requiredPermissions.length > 0) {
    const hasAllPerms = action.requiredPermissions.every((perm) =>
      actor.permissions.includes(perm),
    );
    if (!hasAllPerms) {
      return false;
    }
  }
  return true;
}

/**
 * Pre-LLM deterministic tool filter (Zero Confused Deputy):
 * Unauthorized, disabled, or Tier-3-blocked actions are stripped BEFORE the LLM
 * ever sees the tool list.
 */
export function filterPermittedActions(
  actions: readonly ActionDefinitionDto[],
  actor: Pick<ExecutionActorContext, 'roles' | 'permissions'>,
): ActionDefinitionDto[] {
  return actions.filter(
    (action) =>
      action.isEnabled &&
      action.riskTier !== ActionRiskTier.Tier3Blocked &&
      actorMeetsActionRbac(action, actor),
  );
}

function evaluateCondition(
  condition: PolicyConditionDto,
  context: { input: Record<string, unknown>; user: { attributes: Record<string, unknown> } },
): boolean {
  const actual = getByPath(context, condition.field);
  const expected = condition.value;

  switch (condition.operator) {
    case PolicyOperator.Eq:
      return actual === expected;
    case PolicyOperator.Neq:
      return actual !== expected;
    case PolicyOperator.Gt:
      return typeof actual === 'number' && typeof expected === 'number' && actual > expected;
    case PolicyOperator.Gte:
      return typeof actual === 'number' && typeof expected === 'number' && actual >= expected;
    case PolicyOperator.Lt:
      return typeof actual === 'number' && typeof expected === 'number' && actual < expected;
    case PolicyOperator.Lte:
      return typeof actual === 'number' && typeof expected === 'number' && actual <= expected;
    case PolicyOperator.In:
      return Array.isArray(expected) && typeof actual === 'string' && expected.includes(actual);
    case PolicyOperator.NotIn:
      return Array.isArray(expected) && typeof actual === 'string' && !expected.includes(actual);
    default: {
      const exhaustive: never = condition.operator;
      throw new Error(`Unsupported policy operator: ${String(exhaustive)}`);
    }
  }
}

/**
 * Deterministic Policy Gate evaluated OUTSIDE the LLM before any execution.
 */
export function evaluateActionPolicy(
  action: Pick<
    ActionDefinitionDto,
    'isEnabled' | 'riskTier' | 'requiredRoles' | 'requiredPermissions'
  >,
  rules: readonly ActionPolicyRuleDto[],
  actor: Pick<ExecutionActorContext, 'roles' | 'permissions' | 'attributes'>,
  resolvedInput: Record<string, unknown>,
): PolicyEvaluationResult {
  if (!action.isEnabled) {
    return {
      outcome: PolicyDecisionOutcome.Deny,
      matchedRuleId: null,
      approverRoles: [],
      reason: 'Action is disabled',
    };
  }

  if (action.riskTier === ActionRiskTier.Tier3Blocked) {
    return {
      outcome: PolicyDecisionOutcome.Deny,
      matchedRuleId: null,
      approverRoles: [],
      reason: 'Action is hard-blocked (Tier 3)',
    };
  }

  if (!actorMeetsActionRbac(action, actor)) {
    return {
      outcome: PolicyDecisionOutcome.Deny,
      matchedRuleId: null,
      approverRoles: [],
      reason: 'Actor lacks required roles or permissions',
    };
  }

  const evalContext = { input: resolvedInput, user: { attributes: actor.attributes } };
  const sortedRules = rules
    .filter((rule) => rule.isEnabled)
    .toSorted((a, b) => a.priority - b.priority);

  for (const rule of sortedRules) {
    const matched =
      rule.conditions.length > 0 &&
      rule.conditions.every((cond) => evaluateCondition(cond, evalContext));
    if (!matched) {
      continue;
    }

    switch (rule.effect) {
      case PolicyRuleEffect.Deny:
        return {
          outcome: PolicyDecisionOutcome.Deny,
          matchedRuleId: rule.id,
          approverRoles: [],
          reason: `Denied by policy rule "${rule.name}"`,
        };
      case PolicyRuleEffect.RequireApproval:
        return {
          outcome: PolicyDecisionOutcome.RequireManagerApproval,
          matchedRuleId: rule.id,
          approverRoles: rule.approverRoles,
          reason: `Escalated to manager approval by rule "${rule.name}"`,
        };
      case PolicyRuleEffect.Confirm:
        return {
          outcome: PolicyDecisionOutcome.RequireUserConfirm,
          matchedRuleId: rule.id,
          approverRoles: [],
          reason: `User confirmation required by rule "${rule.name}"`,
        };
      case PolicyRuleEffect.Allow:
        // Never allow auto-executing Tier 2 writes without human oversight unless Tier 0
        if (action.riskTier === ActionRiskTier.Tier0Read) {
          return {
            outcome: PolicyDecisionOutcome.AutoExecute,
            matchedRuleId: rule.id,
            approverRoles: [],
            reason: `Allowed by rule "${rule.name}"`,
          };
        }
        return {
          outcome: PolicyDecisionOutcome.RequireUserConfirm,
          matchedRuleId: rule.id,
          approverRoles: [],
          reason: `Write action requires explicit user confirmation`,
        };
      default: {
        const exhaustive: never = rule.effect;
        throw new Error(`Unsupported rule effect: ${String(exhaustive)}`);
      }
    }
  }

  switch (action.riskTier) {
    case ActionRiskTier.Tier0Read:
      return {
        outcome: PolicyDecisionOutcome.AutoExecute,
        matchedRuleId: null,
        approverRoles: [],
        reason: 'Tier 0 read auto-executed',
      };
    case ActionRiskTier.Tier1WriteLow:
      return {
        outcome: PolicyDecisionOutcome.RequireUserConfirm,
        matchedRuleId: null,
        approverRoles: [],
        reason: 'Tier 1 write requires user confirmation',
      };
    case ActionRiskTier.Tier2WriteHigh:
      return {
        outcome: PolicyDecisionOutcome.RequireManagerApproval,
        matchedRuleId: null,
        approverRoles: [],
        reason: 'Tier 2 high-risk write requires manager approval',
      };
    default:
      return {
        outcome: PolicyDecisionOutcome.Deny,
        matchedRuleId: null,
        approverRoles: [],
        reason: 'Action blocked by default',
      };
  }
}
