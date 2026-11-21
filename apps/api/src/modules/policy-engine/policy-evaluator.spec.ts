import {
  ActionHttpMethod,
  ActionRiskTier,
  PolicyDecisionOutcome,
  PolicyOperator,
  PolicyRuleEffect,
  type ActionDefinitionDto,
  type ActionPolicyRuleDto,
} from '@repix/contracts';
import { evaluateActionPolicy, filterPermittedActions } from './policy-evaluator.js';

function makeAction(overrides: Partial<ActionDefinitionDto> = {}): ActionDefinitionDto {
  return {
    id: 'act-1',
    systemId: 'sys-1',
    slug: 'create_quote',
    displayNameAr: 'إنشاء عرض سعر',
    displayNameEn: 'Create Quote',
    description: 'Create sales quote',
    httpMethod: ActionHttpMethod.Post,
    pathTemplate: '/api/repix/quotes',
    inputSchemaJson: { type: 'object', properties: {} },
    requestMappingJson: null,
    responseRootPath: null,
    errorMessagePath: null,
    serverBoundParamsJson: null,
    lookupBindingsJson: null,
    outputAllowlist: ['id'],
    riskTier: ActionRiskTier.Tier1WriteLow,
    requiredRoles: ['sales_agent', 'sales_manager'],
    requiredPermissions: ['quotes:create'],
    isEnabled: true,
    version: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

describe('policy-evaluator', () => {
  it('strips unauthorized, disabled, and Tier 3 actions BEFORE the LLM sees them', () => {
    const actions: ActionDefinitionDto[] = [
      makeAction({
        slug: 'search_customers',
        riskTier: ActionRiskTier.Tier0Read,
        requiredPermissions: [],
      }),
      makeAction({
        slug: 'issue_refund',
        requiredRoles: ['finance_manager'],
        requiredPermissions: [],
      }),
      makeAction({
        slug: 'disabled_action',
        isEnabled: false,
        requiredRoles: [],
        requiredPermissions: [],
      }),
      makeAction({
        slug: 'drop_all',
        riskTier: ActionRiskTier.Tier3Blocked,
        requiredRoles: [],
        requiredPermissions: [],
      }),
    ];

    const allowed = filterPermittedActions(actions, {
      roles: ['sales_agent'],
      permissions: ['quotes:create'],
    });
    expect(allowed.map((a) => a.slug)).toEqual(['search_customers']);
  });

  it('escalates create_quote from Tier 1 to Tier 2 sales_manager when discount_pct > 10', () => {
    const action = makeAction();
    const rules: ActionPolicyRuleDto[] = [
      {
        id: 'rule-discount',
        actionId: action.id,
        name: 'High discount requires manager approval',
        conditions: [{ field: 'input.discount_pct', operator: PolicyOperator.Gt, value: 10 }],
        effect: PolicyRuleEffect.RequireApproval,
        approverRoles: ['sales_manager'],
        priority: 10,
        isEnabled: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
    const actor = {
      roles: ['sales_agent'],
      permissions: ['quotes:create'],
      attributes: { branch_id: 'cairo_01' },
    };

    const lowDiscount = evaluateActionPolicy(action, rules, actor, { discount_pct: 8 });
    expect(lowDiscount.outcome).toBe(PolicyDecisionOutcome.RequireUserConfirm);

    const highDiscount = evaluateActionPolicy(action, rules, actor, { discount_pct: 15 });
    expect(highDiscount.outcome).toBe(PolicyDecisionOutcome.RequireManagerApproval);
    expect(highDiscount.approverRoles).toEqual(['sales_manager']);
    expect(highDiscount.matchedRuleId).toBe('rule-discount');
  });
});
