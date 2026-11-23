import { PolicyOperator, PolicyRuleEffect } from '@repix/contracts';
import type { ActionDefinitionDto, ActionPolicyRuleDto } from '@repix/contracts';
import { useEffect, useId, useMemo, useState, type FormEvent, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AddCircleIcon, ShieldUserIcon, StarsMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { actionStudioApi } from './action-studio-api';
import { ApproverRoleChips } from './action-role-access-picker';
import { splitCsvList } from './action-studio-constants';
import {
  extractActionFieldSuggestions,
  formatPolicyRuleSentence,
  POLICY_EFFECT_META,
  POLICY_OPERATOR_LABELS,
  POLICY_RULE_TEMPLATES,
  validatePolicyRuleForm,
  type PolicyRuleTemplate,
  type PolicyRuleValidationErrors,
} from './policy-rule-helpers';
import { ActivePolicyRulesList, PolicyDecisionDiagram } from './policy-rules-overview';

interface PolicyRulesPanelProps {
  workspaceId: string;
  action: ActionDefinitionDto;
  canEdit: boolean;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

const EFFECT_ORDER: PolicyRuleEffect[] = [
  PolicyRuleEffect.RequireApproval,
  PolicyRuleEffect.Confirm,
  PolicyRuleEffect.Deny,
  PolicyRuleEffect.Allow,
];

export function PolicyRulesPanel({
  workspaceId,
  action,
  canEdit,
  onError,
  onSuccess,
}: PolicyRulesPanelProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const actionId = action.id;
  const nameId = useId();
  const fieldId = useId();
  const valueId = useId();
  const rolesId = useId();

  const [rules, setRules] = useState<ActionPolicyRuleDto[]>([]);
  const [ruleName, setRuleName] = useState('');
  const [ruleField, setRuleField] = useState('input.discount_pct');
  const [ruleOperator, setRuleOperator] = useState<PolicyOperator>(PolicyOperator.Gt);
  const [ruleValue, setRuleValue] = useState('10');
  const [ruleEffect, setRuleEffect] = useState<PolicyRuleEffect>(PolicyRuleEffect.RequireApproval);
  const [ruleApproverRoles, setRuleApproverRoles] = useState('sales_manager');
  const [fieldErrors, setFieldErrors] = useState<PolicyRuleValidationErrors>({});
  const [creating, setCreating] = useState(false);

  const fieldSuggestions = useMemo(
    () => extractActionFieldSuggestions(action.inputSchemaJson),
    [action.inputSchemaJson],
  );

  useEffect(() => {
    const controller = new AbortController();
    async function run(): Promise<void> {
      try {
        const nextRules = await actionStudioApi.listPolicyRules(
          workspaceId,
          actionId,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setRules(nextRules);
        }
      } catch {
        // Ignore abort/error
      }
    }
    void run();
    return () => controller.abort();
  }, [workspaceId, actionId]);

  const applyTemplate = (tpl: PolicyRuleTemplate): void => {
    setRuleName(isAr ? tpl.nameAr : tpl.nameEn);
    setRuleField(tpl.field);
    setRuleOperator(tpl.operator);
    setRuleValue(tpl.value);
    setRuleEffect(tpl.effect);
    setRuleApproverRoles(tpl.approverRoles);
    setFieldErrors({});
  };

  const handleCreate = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!canEdit) {
      return;
    }
    const validation = validatePolicyRuleForm(
      { name: ruleName, field: ruleField, value: ruleValue },
      isAr,
    );
    setFieldErrors(validation.errors);
    if (!validation.ok) {
      return;
    }

    setCreating(true);
    onError(null);
    try {
      const numericVal = Number(ruleValue);
      const parsedVal =
        Number.isNaN(numericVal) || ruleValue.trim() === '' ? ruleValue.trim() : numericVal;
      await actionStudioApi.createPolicyRule(workspaceId, actionId, {
        name: ruleName.trim(),
        conditions: [{ field: ruleField.trim(), operator: ruleOperator, value: parsedVal }],
        effect: ruleEffect,
        approverRoles:
          ruleEffect === PolicyRuleEffect.RequireApproval ? splitCsvList(ruleApproverRoles) : [],
      });
      setRules(await actionStudioApi.listPolicyRules(workspaceId, actionId));
      setRuleName('');
      setFieldErrors({});
      onSuccess(t('copilotRuleCreated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (ruleId: string): Promise<void> => {
    if (!canEdit) {
      return;
    }
    try {
      await actionStudioApi.deletePolicyRule(workspaceId, actionId, ruleId);
      setRules(await actionStudioApi.listPolicyRules(workspaceId, actionId));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  const liveSentence = formatPolicyRuleSentence(
    {
      field: ruleField,
      operator: ruleOperator,
      value: ruleValue,
      effect: ruleEffect,
      approverRoles: splitCsvList(ruleApproverRoles),
    },
    isAr,
  );

  return (
    <Card className="space-y-5 p-6">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldUserIcon aria-hidden="true" className="size-4.5 text-primary" />
          <span>{isAr ? 'قواعد الأمان والموافقات لهذه الأداة' : t('copilotPolicyRulesTitle')}</span>
        </CardTitle>
        <CardDescription className="mt-1">
          {isAr
            ? 'ضع شروطاً ذكية بلغة بسيطة — مثل طلب موافقة المدير إذا زاد الخصم أو المبلغ عن حد معين.'
            : 'Set plain-language safety rules — e.g. require manager approval when a discount or amount exceeds a limit.'}
        </CardDescription>
      </CardHeader>

      <PolicyDecisionDiagram />

      <ActivePolicyRulesList rules={rules} canEdit={canEdit} onDelete={handleDelete} />

      {/* Non-Tech Friendly Rule Builder */}
      {canEdit ? (
        <div className="space-y-4 border-t border-border pt-4">
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <StarsMinimalisticIcon aria-hidden="true" className="size-3.5 text-primary" />
              <span>
                {isAr
                  ? 'قوالب جاهزة بضغطة زر (اختر قالباً أو عدّل كما تريد):'
                  : 'Quick 1-click templates:'}
              </span>
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {POLICY_RULE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="cursor-pointer rounded-lg border border-border bg-card p-2.5 text-start transition-colors hover:border-primary/50 hover:bg-primary/[0.03]"
                >
                  <p className="text-xs font-semibold text-foreground">
                    {isAr ? tpl.titleAr : tpl.titleEn}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {isAr ? tpl.hintAr : tpl.hintEn}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={(e) => void handleCreate(e)} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label htmlFor={nameId} className="block space-y-1">
                <span className="text-xs font-medium text-foreground">
                  {isAr ? '١. اسم القاعدة (وصف واضح لك)' : '1. Rule Name'}
                </span>
                <Input
                  id={nameId}
                  aria-invalid={Boolean(fieldErrors.name)}
                  placeholder={
                    isAr
                      ? 'مثال: موافقة المدير على الخصم الكبير'
                      : 'e.g. Manager Approval on Big Discount'
                  }
                  value={ruleName}
                  onChange={(e) => {
                    setRuleName(e.target.value);
                    setFieldErrors((p) => ({ ...p, name: undefined }));
                  }}
                />
                {fieldErrors.name ? (
                  <p role="alert" className="text-xs font-medium text-error">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </label>

              <label htmlFor={fieldId} className="block space-y-1">
                <span className="text-xs font-medium text-foreground">
                  {isAr ? '٢. أي حقل نراقبه؟' : '2. Which field should we check?'}
                </span>
                <Input
                  id={fieldId}
                  dir="ltr"
                  aria-invalid={Boolean(fieldErrors.field)}
                  placeholder="input.discount_pct"
                  value={ruleField}
                  onChange={(e) => {
                    setRuleField(e.target.value);
                    setFieldErrors((p) => ({ ...p, field: undefined }));
                  }}
                />
                {fieldErrors.field ? (
                  <p role="alert" className="text-xs font-medium text-error">
                    {fieldErrors.field}
                  </p>
                ) : null}
              </label>
            </div>

            {fieldSuggestions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">
                  {isAr ? 'حقول هذه الأداة (اضغط للاختيار):' : 'Fields in this action:'}
                </span>
                {fieldSuggestions.map((s) => (
                  <button
                    key={s.path}
                    type="button"
                    onClick={() => {
                      setRuleField(s.path);
                      setFieldErrors((p) => ({ ...p, field: undefined }));
                    }}
                    className={cn(
                      'cursor-pointer rounded-full border px-2 py-0.5 font-mono text-[11px] transition-colors',
                      ruleField === s.path
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground hover:border-primary/40',
                    )}
                  >
                    {s.key}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <span className="text-xs font-medium text-foreground">
                  {isAr ? '٣. نوع المقارنة' : '3. Condition'}
                </span>
                <Listbox
                  aria-label={isAr ? 'نوع المقارنة' : 'Operator'}
                  value={ruleOperator}
                  onChange={setRuleOperator}
                  options={[
                    { value: PolicyOperator.Gt, label: POLICY_OPERATOR_LABELS.gt[locale] },
                    { value: PolicyOperator.Gte, label: POLICY_OPERATOR_LABELS.gte[locale] },
                    { value: PolicyOperator.Eq, label: POLICY_OPERATOR_LABELS.eq[locale] },
                    { value: PolicyOperator.Lt, label: POLICY_OPERATOR_LABELS.lt[locale] },
                  ]}
                />
              </div>

              <label htmlFor={valueId} className="block space-y-1">
                <span className="text-xs font-medium text-foreground">
                  {isAr ? '٤. القيمة الحدّية (الرقم أو النص)' : '4. Threshold Value'}
                </span>
                <Input
                  id={valueId}
                  dir="ltr"
                  aria-invalid={Boolean(fieldErrors.value)}
                  placeholder="10"
                  value={ruleValue}
                  onChange={(e) => {
                    setRuleValue(e.target.value);
                    setFieldErrors((p) => ({ ...p, value: undefined }));
                  }}
                />
                {fieldErrors.value ? (
                  <p role="alert" className="text-xs font-medium text-error">
                    {fieldErrors.value}
                  </p>
                ) : null}
              </label>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-foreground">
                {isAr ? '٥. ماذا يفعل المساعد عند تحقق الشرط؟' : '5. What should happen?'}
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {EFFECT_ORDER.map((eff) => {
                  const meta = POLICY_EFFECT_META[eff];
                  const active = ruleEffect === eff;
                  return (
                    <button
                      key={eff}
                      type="button"
                      onClick={() => setRuleEffect(eff)}
                      className={cn(
                        'cursor-pointer rounded-lg border p-3 text-start transition-all',
                        active
                          ? 'border-primary bg-primary/[0.05] ring-1 ring-primary/30'
                          : 'border-border bg-card hover:border-primary/40',
                      )}
                    >
                      <Badge variant={meta.badgeVariant}>
                        {isAr ? meta.labelAr : meta.labelEn}
                      </Badge>
                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {isAr ? meta.descAr : meta.descEn}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {ruleEffect === PolicyRuleEffect.RequireApproval ? (
              <div className="space-y-1">
                <label htmlFor={rolesId} className="block space-y-1">
                  <span className="text-xs font-medium text-foreground">
                    {isAr
                      ? 'من يملك صلاحية الموافقة؟ (المالك والمدير يملكونها دائماً)'
                      : 'Who can approve? (Owners & Admins can always approve)'}
                  </span>
                  <Input
                    id={rolesId}
                    dir="ltr"
                    placeholder="owner, admin, sales_manager"
                    value={ruleApproverRoles}
                    onChange={(e) => setRuleApproverRoles(e.target.value)}
                  />
                </label>
                <ApproverRoleChips value={ruleApproverRoles} onChange={setRuleApproverRoles} />
              </div>
            ) : null}

            {/* Live Plain-Language Preview */}
            <div className="rounded-lg border border-primary/25 bg-primary/[0.04] p-3 text-xs">
              <p className="font-semibold text-primary">
                {isAr ? 'معاينة القاعدة بلغة واضحة:' : 'Plain-language rule preview:'}
              </p>
              <p className="mt-1 font-medium text-foreground">{liveSentence}</p>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={creating}>
                {creating ? <Spinner /> : <AddCircleIcon aria-hidden="true" className="size-4" />}
                <span>{t('copilotAddRuleButton')}</span>
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </Card>
  );
}
