import { PolicyOperator, PolicyRuleEffect } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  extractActionFieldSuggestions,
  formatPolicyRuleSentence,
  POLICY_RULE_TEMPLATES,
  validatePolicyRuleForm,
} from './policy-rule-helpers';

describe('policy-rule-helpers', () => {
  it('extracts field suggestions from JSON schema properties', () => {
    const suggestions = extractActionFieldSuggestions({
      type: 'object',
      properties: {
        discount_pct: { type: 'number', description: 'Discount percentage' },
        customer_id: { type: 'string' },
      },
    });
    expect(suggestions).toEqual([
      { key: 'discount_pct', path: 'input.discount_pct', description: 'Discount percentage' },
      { key: 'customer_id', path: 'input.customer_id', description: null },
    ]);
  });

  it('formats readable Arabic and English sentences for policy rules', () => {
    const ar = formatPolicyRuleSentence(
      {
        field: 'input.discount_pct',
        operator: PolicyOperator.Gt,
        value: '10',
        effect: PolicyRuleEffect.RequireApproval,
        approverRoles: ['sales_manager'],
      },
      true,
    );
    expect(ar).toContain('نسبة الخصم');
    expect(ar).toContain('أكبر من');
    expect(ar).toContain('اطلب موافقة المدير');
    expect(ar).toContain('sales_manager');

    const en = formatPolicyRuleSentence(
      {
        field: 'input.amount',
        operator: PolicyOperator.Gte,
        value: '5000',
        effect: PolicyRuleEffect.Deny,
        approverRoles: [],
      },
      false,
    );
    expect(en).toContain('amount');
    expect(en).toContain('at least');
    expect(en).toContain('Block Automatically');
  });

  it('validates missing rule fields cleanly', () => {
    const invalid = validatePolicyRuleForm({ name: '', field: '', value: '' }, true);
    expect(invalid.ok).toBe(false);
    expect(invalid.errors.name).toBeTruthy();
    expect(invalid.errors.field).toBeTruthy();
    expect(invalid.errors.value).toBeTruthy();

    const valid = validatePolicyRuleForm(
      { name: 'Discount Rule', field: 'input.discount_pct', value: '10' },
      false,
    );
    expect(valid.ok).toBe(true);
    expect(POLICY_RULE_TEMPLATES.length).toBeGreaterThanOrEqual(3);
  });
});
