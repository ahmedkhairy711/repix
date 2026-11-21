import { PolicyOperator, PolicyRuleEffect } from '@repix/contracts';
import type { ActionPolicyRuleDto } from '@repix/contracts';
import { useEffect, useState, type FormEvent, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TrashBinMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { splitCsvList } from './action-studio-constants';

interface PolicyRulesPanelProps {
  workspaceId: string;
  actionId: string;
  canEdit: boolean;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

export function PolicyRulesPanel({
  workspaceId,
  actionId,
  canEdit,
  onError,
  onSuccess,
}: PolicyRulesPanelProps): ReactElement {
  const { t } = useLocale();
  const [rules, setRules] = useState<ActionPolicyRuleDto[]>([]);
  const [ruleName, setRuleName] = useState('');
  const [ruleField, setRuleField] = useState('input.discount_pct');
  const [ruleOperator, setRuleOperator] = useState<PolicyOperator>(PolicyOperator.Gt);
  const [ruleValue, setRuleValue] = useState('10');
  const [ruleEffect, setRuleEffect] = useState<PolicyRuleEffect>(PolicyRuleEffect.RequireApproval);
  const [ruleApproverRoles, setRuleApproverRoles] = useState('sales_manager');
  const [creating, setCreating] = useState(false);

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

  const handleCreate = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!canEdit) {
      return;
    }
    setCreating(true);
    onError(null);
    try {
      const numericVal = Number(ruleValue);
      const parsedVal =
        Number.isNaN(numericVal) || ruleValue.trim() === '' ? ruleValue : numericVal;
      await actionStudioApi.createPolicyRule(workspaceId, actionId, {
        name: ruleName.trim(),
        conditions: [{ field: ruleField.trim(), operator: ruleOperator, value: parsedVal }],
        effect: ruleEffect,
        approverRoles: splitCsvList(ruleApproverRoles),
      });
      setRules(await actionStudioApi.listPolicyRules(workspaceId, actionId));
      setRuleName('');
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

  return (
    <Card className="space-y-4 p-6">
      <CardHeader className="p-0">
        <CardTitle className="text-base">{t('copilotPolicyRulesTitle')}</CardTitle>
        <CardDescription className="mt-1">{t('copilotPolicyRulesDesc')}</CardDescription>
      </CardHeader>

      {rules.length > 0 ? (
        <ul className="space-y-2">
          {rules.map((rule) => (
            <li
              key={rule.id}
              className="flex items-center justify-between gap-2 rounded-sm border border-border px-3 py-2 text-xs"
            >
              <div>
                <span className="font-semibold">{rule.name}</span> ·{' '}
                <span dir="ltr" className="font-mono">
                  {rule.conditions
                    .map((c) => `${c.field} ${c.operator} ${String(c.value)}`)
                    .join(' AND ')}
                </span>{' '}
                → <Badge variant="outline">{rule.effect}</Badge>
              </div>
              {canEdit ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleDelete(rule.id)}
                >
                  <TrashBinMinimalisticIcon aria-hidden="true" className="size-3.5" />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {canEdit ? (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <Input
            required
            placeholder={t('copilotRuleNamePlaceholder')}
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
          />
          <Input
            required
            dir="ltr"
            placeholder="input.discount_pct"
            value={ruleField}
            onChange={(e) => setRuleField(e.target.value)}
          />
          <div className="flex gap-2">
            <Listbox
              aria-label="Operator"
              value={ruleOperator}
              onChange={setRuleOperator}
              options={[
                { value: PolicyOperator.Gt, label: '>' },
                { value: PolicyOperator.Gte, label: '>=' },
                { value: PolicyOperator.Eq, label: '=' },
                { value: PolicyOperator.Lt, label: '<' },
              ]}
            />
            <Input
              required
              dir="ltr"
              value={ruleValue}
              onChange={(e) => setRuleValue(e.target.value)}
            />
          </div>
          <Listbox
            aria-label="Effect"
            value={ruleEffect}
            onChange={setRuleEffect}
            options={[
              { value: PolicyRuleEffect.RequireApproval, label: 'Require Approval' },
              { value: PolicyRuleEffect.Confirm, label: 'Confirm' },
              { value: PolicyRuleEffect.Deny, label: 'Deny' },
              { value: PolicyRuleEffect.Allow, label: 'Allow' },
            ]}
          />
          <Input
            dir="ltr"
            placeholder="sales_manager, finance_admin"
            value={ruleApproverRoles}
            onChange={(e) => setRuleApproverRoles(e.target.value)}
          />
          <Button type="submit" disabled={creating}>
            {creating ? <Spinner /> : null}
            <span>{t('copilotAddRuleButton')}</span>
          </Button>
        </form>
      ) : null}
    </Card>
  );
}
