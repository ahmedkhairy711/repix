import type { ActionPolicyRuleDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { formatPolicyRuleSentence, POLICY_EFFECT_META } from './policy-rule-helpers';

export function PolicyDecisionDiagram(): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  return (
    <div className="grid grid-cols-1 gap-2 rounded-xl border border-border/80 bg-muted/30 p-3.5 sm:grid-cols-3">
      <div className="rounded-lg bg-card p-2.5 text-xs">
        <Badge variant="outline">{isAr ? '١. إذا تحقق الشرط' : '1. If Condition'}</Badge>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {isAr ? 'مثلاً: نسبة الخصم أكبر من 10%' : 'e.g. Discount percentage is greater than 10%'}
        </p>
      </div>
      <div className="rounded-lg bg-card p-2.5 text-xs">
        <Badge variant="warning">{isAr ? '٢. يتدخل الحارس' : '2. Guardrail Acts'}</Badge>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {isAr
            ? 'يوقف التنفيذ أو يطلب تأكيد الموظف أو يرفض'
            : 'Pauses for approval, asks to confirm, or blocks'}
        </p>
      </div>
      <div className="rounded-lg bg-card p-2.5 text-xs">
        <Badge variant="success">{isAr ? '٣. القرار والمراقبة' : '3. Tracked in Approvals'}</Badge>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          {isAr
            ? 'يظهر الطلب للمدير في تبويب «الموافقات» بضغطة زر'
            : 'Appears in the Approvals tab for 1-click decision'}
        </p>
      </div>
    </div>
  );
}

interface ActivePolicyRulesListProps {
  rules: ActionPolicyRuleDto[];
  canEdit: boolean;
  onDelete: (ruleId: string) => Promise<void>;
}

export function ActivePolicyRulesList({
  rules,
  canEdit,
  onDelete,
}: ActivePolicyRulesListProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  if (rules.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">
        {isAr
          ? 'لا توجد قواعد خاصة لهذه الأداة بعد — تعتمد حالياً على مستوى الأمان الأساسي فقط.'
          : 'No custom rules yet — this action currently uses its default safety level.'}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-foreground">
        {isAr
          ? `القواعد المفعّلة حالياً (${String(rules.length)})`
          : `Active rules (${String(rules.length)})`}
      </p>
      <ul className="space-y-2">
        {rules.map((rule) => {
          const meta = POLICY_EFFECT_META[rule.effect];
          const firstCond = rule.conditions[0];
          const sentence = firstCond
            ? formatPolicyRuleSentence(
                {
                  field: firstCond.field,
                  operator: firstCond.operator,
                  value: String(firstCond.value),
                  effect: rule.effect,
                  approverRoles: rule.approverRoles,
                },
                isAr,
              )
            : '';
          return (
            <li
              key={rule.id}
              className={cn(
                'flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-xs',
                meta.borderClass,
              )}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-foreground">{rule.name}</span>
                  <Badge variant={meta.badgeVariant}>{isAr ? meta.labelAr : meta.labelEn}</Badge>
                </div>
                {sentence ? <p className="text-muted-foreground">{sentence}</p> : null}
              </div>
              {canEdit ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-label={isAr ? 'حذف القاعدة' : 'Delete rule'}
                  onClick={() => void onDelete(rule.id)}
                >
                  <TrashBinMinimalisticIcon aria-hidden="true" className="size-3.5" />
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
