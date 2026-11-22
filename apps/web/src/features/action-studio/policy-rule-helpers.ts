import { PolicyOperator, PolicyRuleEffect } from '@repix/contracts';

export interface PolicyRuleTemplate {
  id: string;
  titleAr: string;
  titleEn: string;
  hintAr: string;
  hintEn: string;
  nameAr: string;
  nameEn: string;
  field: string;
  operator: PolicyOperator;
  value: string;
  effect: PolicyRuleEffect;
  approverRoles: string;
}

export interface PolicyEffectMeta {
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
  badgeVariant: 'success' | 'warning' | 'error' | 'info';
  borderClass: string;
}

export const POLICY_EFFECT_META: Record<PolicyRuleEffect, PolicyEffectMeta> = {
  [PolicyRuleEffect.RequireApproval]: {
    labelAr: 'اطلب موافقة المدير',
    labelEn: 'Require Manager Approval',
    descAr: 'يتوقف التنفيذ حتى يوافق المدير من تبويب «الموافقات»',
    descEn: 'Pauses execution until a manager approves in the Approvals tab',
    badgeVariant: 'warning',
    borderClass: 'border-warning/40 bg-warning/5',
  },
  [PolicyRuleEffect.Confirm]: {
    labelAr: 'اطلب تأكيد الموظف أولاً',
    labelEn: 'Ask Employee to Confirm',
    descAr: 'يعرض المساعد ملخص العملية ويطلب من الموظف الضغط على «تأكيد»',
    descEn: 'Shows a summary card and asks the employee to click Confirm',
    badgeVariant: 'info',
    borderClass: 'border-info/40 bg-info/5',
  },
  [PolicyRuleEffect.Deny]: {
    labelAr: 'امنع التنفيذ تماماً',
    labelEn: 'Block Automatically',
    descAr: 'يرفض المساعد العملية فوراً ويشرح السبب للموظف',
    descEn: 'Immediately blocks the action and explains why to the user',
    badgeVariant: 'error',
    borderClass: 'border-error/40 bg-error/5',
  },
  [PolicyRuleEffect.Allow]: {
    labelAr: 'اسمح بالتنفيذ فوراً',
    labelEn: 'Allow Immediately',
    descAr: 'تُنفّذ العملية مباشرة بدون انتظار موافقة إضافية',
    descEn: 'Executes immediately without extra approval prompts',
    badgeVariant: 'success',
    borderClass: 'border-success/40 bg-success/5',
  },
};

export const POLICY_OPERATOR_LABELS: Record<PolicyOperator, { ar: string; en: string }> = {
  [PolicyOperator.Gt]: { ar: 'أكبر من (>)', en: 'greater than (>)' },
  [PolicyOperator.Gte]: { ar: 'أكبر من أو يساوي (>=)', en: 'at least (>=)' },
  [PolicyOperator.Eq]: { ar: 'يساوي (=)', en: 'equals (=)' },
  [PolicyOperator.Neq]: { ar: 'لا يساوي (!=)', en: 'does not equal (!=)' },
  [PolicyOperator.Lt]: { ar: 'أصغر من (<)', en: 'less than (<)' },
  [PolicyOperator.Lte]: { ar: 'أصغر من أو يساوي (<=)', en: 'at most (<=)' },
  [PolicyOperator.In]: { ar: 'ضمن القائمة (in)', en: 'is one of (in)' },
  [PolicyOperator.NotIn]: { ar: 'ليس ضمن القائمة (not_in)', en: 'is not one of (not_in)' },
};

export const POLICY_RULE_TEMPLATES: PolicyRuleTemplate[] = [
  {
    id: 'discount-cap',
    titleAr: 'موافقة المدير على الخصم الكبير',
    titleEn: 'Manager approval on large discounts',
    hintAr: 'إذا زاد الخصم عن 10% اطلب موافقة مدير المبيعات',
    hintEn: 'Require sales manager approval when discount exceeds 10%',
    nameAr: 'موافقة مدير المبيعات على الخصم > 10%',
    nameEn: 'Sales Manager Approval for Discount > 10%',
    field: 'input.discount_pct',
    operator: PolicyOperator.Gt,
    value: '10',
    effect: PolicyRuleEffect.RequireApproval,
    approverRoles: 'sales_manager',
  },
  {
    id: 'high-amount',
    titleAr: 'موافقة مالية للمبالغ الكبيرة',
    titleEn: 'Finance approval for high amounts',
    hintAr: 'إذا كان المبلغ 5000 أو أكثر اطلب موافقة الإدارة المالية',
    hintEn: 'Require finance approval when amount is 5000 or more',
    nameAr: 'موافقة الإدارة المالية على المبالغ الكبيرة',
    nameEn: 'Finance Approval for High Amount',
    field: 'input.amount',
    operator: PolicyOperator.Gte,
    value: '5000',
    effect: PolicyRuleEffect.RequireApproval,
    approverRoles: 'finance_admin',
  },
  {
    id: 'block-delete',
    titleAr: 'منع الحذف النهائي تلقائياً',
    titleEn: 'Block permanent deletion',
    hintAr: 'امنع أي عملية تحتوي على خيار الحذف النهائي',
    hintEn: 'Automatically block requests attempting hard deletion',
    nameAr: 'منع الحذف النهائي من المساعد',
    nameEn: 'Block Permanent Delete via Copilot',
    field: 'input.force_delete',
    operator: PolicyOperator.Eq,
    value: 'true',
    effect: PolicyRuleEffect.Deny,
    approverRoles: '',
  },
];

export interface ActionFieldSuggestion {
  key: string;
  path: string;
  description: string | null;
}

export function extractActionFieldSuggestions(
  inputSchemaJson: Record<string, unknown> | null | undefined,
): ActionFieldSuggestion[] {
  if (!inputSchemaJson) {
    return [];
  }
  const properties = inputSchemaJson.properties;
  if (typeof properties !== 'object' || properties === null || Array.isArray(properties)) {
    return [];
  }
  const suggestions: ActionFieldSuggestion[] = [];
  for (const [key, rawDef] of Object.entries(properties)) {
    let description: string | null = null;
    if (typeof rawDef === 'object' && rawDef !== null && !Array.isArray(rawDef)) {
      const desc = Reflect.get(rawDef, 'description');
      if (typeof desc === 'string' && desc.trim().length > 0) {
        description = desc.trim();
      }
    }
    suggestions.push({
      key,
      path: key.startsWith('input.') ? key : `input.${key}`,
      description,
    });
  }
  return suggestions;
}

export function formatFieldHumanLabel(field: string, isAr: boolean): string {
  const clean = field.trim().replace(/^input\./, '');
  if (!clean) {
    return isAr ? 'الحقل' : 'field';
  }
  const known: Record<string, { ar: string; en: string }> = {
    discount_pct: { ar: 'نسبة الخصم', en: 'discount %' },
    discount: { ar: 'الخصم', en: 'discount' },
    amount: { ar: 'المبلغ', en: 'amount' },
    total: { ar: 'الإجمالي', en: 'total' },
    status: { ar: 'الحالة', en: 'status' },
    force_delete: { ar: 'الحذف النهائي', en: 'permanent delete' },
  };
  const match = known[clean];
  if (match) {
    return isAr ? `${match.ar} (${clean})` : `${match.en} (${clean})`;
  }
  return clean;
}

export interface PolicyRuleSentenceInput {
  field: string;
  operator: PolicyOperator;
  value: string;
  effect: PolicyRuleEffect;
  approverRoles: string[];
}

export function formatPolicyRuleSentence(input: PolicyRuleSentenceInput, isAr: boolean): string {
  const fieldLabel = formatFieldHumanLabel(input.field, isAr);
  const opLabel = POLICY_OPERATOR_LABELS[input.operator][isAr ? 'ar' : 'en'];
  const valLabel = input.value.trim() || '…';
  const effectMeta = POLICY_EFFECT_META[input.effect];
  const effectLabel = isAr ? effectMeta.labelAr : effectMeta.labelEn;
  const roles = input.approverRoles.filter(Boolean);

  if (isAr) {
    const approverSuffix =
      input.effect === PolicyRuleEffect.RequireApproval && roles.length > 0
        ? ` (${roles.join('، ')})`
        : '';
    return `عندما تكون قيمة «${fieldLabel}» ${opLabel} «${valLabel}» ← ${effectLabel}${approverSuffix}.`;
  }
  const approverSuffix =
    input.effect === PolicyRuleEffect.RequireApproval && roles.length > 0
      ? ` (${roles.join(', ')})`
      : '';
  return `When "${fieldLabel}" is ${opLabel} "${valLabel}" → ${effectLabel}${approverSuffix}.`;
}

export interface PolicyRuleValidationErrors {
  name?: string;
  field?: string;
  value?: string;
}

export function validatePolicyRuleForm(
  input: { name: string; field: string; value: string },
  isAr: boolean,
): { ok: boolean; errors: PolicyRuleValidationErrors } {
  const errors: PolicyRuleValidationErrors = {};
  if (input.name.trim().length < 2) {
    errors.name = isAr
      ? 'اكتب اسماً واضحاً للقاعدة (مثال: موافقة المدير على الخصم الكبير).'
      : 'Enter a clear name for this rule (at least 2 characters).';
  }
  if (!input.field.trim()) {
    errors.field = isAr
      ? 'اختر الحقل الذي تريد مراقبته (مثال: input.discount_pct).'
      : 'Choose or type the field to check (e.g. input.discount_pct).';
  }
  if (!input.value.trim()) {
    errors.value = isAr
      ? 'أدخل القيمة الحدّية للشرط (مثال: 10 أو 5000).'
      : 'Enter a threshold value (e.g. 10 or 5000).';
  }
  return { ok: Object.keys(errors).length === 0, errors };
}
