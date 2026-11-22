import { ActionRiskTier } from '@repix/contracts';
import type { ActionDefinitionDto, ExternalSystemDto } from '@repix/contracts';
import { useMemo, useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { BoltIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { ActionDryRunPanel } from './action-dry-run-panel';
import { ActionSettingsEditor } from './action-settings-editor';
import { actionStudioApi } from './action-studio-api';
import { RISK_LABELS } from './action-studio-constants';
import { CreateActionCards } from './create-action-cards';
import { PolicyRulesPanel } from './policy-rules-panel';

interface ActionsCatalogTabProps {
  workspaceId: string;
  canEdit: boolean;
  selectedSystem: ExternalSystemDto | null;
  actions: ActionDefinitionDto[];
  selectedAction: ActionDefinitionDto | null;
  onSelectAction: (actionId: string) => void;
  onReloadActions: (systemId: string) => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

export function ActionsCatalogTab({
  workspaceId,
  canEdit,
  selectedSystem,
  actions,
  selectedAction,
  onSelectAction,
  onReloadActions,
  onError,
  onSuccess,
}: ActionsCatalogTabProps): ReactElement {
  const { t, locale } = useLocale();
  const [actionSearch, setActionSearch] = useState('');
  const [bulkToggling, setBulkToggling] = useState(false);

  const filteredActions = useMemo(() => {
    const q = actionSearch.trim().toLowerCase();
    if (!q) {
      return actions;
    }
    return actions.filter(
      (a) =>
        a.slug.toLowerCase().includes(q) ||
        a.displayNameAr.toLowerCase().includes(q) ||
        a.displayNameEn.toLowerCase().includes(q) ||
        a.pathTemplate.toLowerCase().includes(q),
    );
  }, [actions, actionSearch]);

  if (!selectedSystem) {
    return <Alert variant="info">{t('copilotSelectSystemFirst')}</Alert>;
  }

  const systemId = selectedSystem.id;

  const handleBulkEnableReads = async (): Promise<void> => {
    if (!canEdit) {
      return;
    }
    setBulkToggling(true);
    onError(null);
    onSuccess(null);
    try {
      const res = await actionStudioApi.bulkToggleActions(workspaceId, systemId, {
        tierFilter: ActionRiskTier.Tier0Read,
        isEnabled: true,
      });
      await onReloadActions(systemId);
      onSuccess(
        locale === 'ar'
          ? `تم تفعيل ${String(res.updatedCount)} أداة قراءة آمنة (Tier 0) بنجاح.`
          : `Enabled ${String(res.updatedCount)} safe read (Tier 0) actions.`,
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setBulkToggling(false);
    }
  };

  const handleToggleEnabled = async (action: ActionDefinitionDto): Promise<void> => {
    if (!canEdit) {
      return;
    }
    onError(null);
    try {
      await actionStudioApi.updateAction(workspaceId, systemId, action.id, {
        isEnabled: !action.isEnabled,
        expectedVersion: action.version,
      });
      await onReloadActions(systemId);
      onSuccess(locale === 'ar' ? 'تم تحديث حالة الأداة بنجاح.' : 'Action updated.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardHeader className="p-0">
            <CardTitle className="text-base">
              {t('copilotActionsListTitle')} — {selectedSystem.name}
            </CardTitle>
          </CardHeader>
          {actions.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={actionSearch}
                onChange={(e) => setActionSearch(e.target.value)}
                placeholder={locale === 'ar' ? 'ابحث بالاسم أو المسار…' : 'Search by name or path…'}
                className="w-52"
              />
              {canEdit ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={bulkToggling}
                  onClick={() => void handleBulkEnableReads()}
                >
                  {bulkToggling ? <Spinner /> : <BoltIcon aria-hidden="true" className="size-4" />}
                  <span>
                    {locale === 'ar'
                      ? 'تفعيل كل القراءات الآمنة (Tier 0)'
                      : 'Enable All Read Actions (Tier 0)'}
                  </span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {actions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('copilotNoActionsYet')}</p>
        ) : (
          <div className="space-y-3">
            {filteredActions.map((action) => (
              <div
                key={action.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3.5"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{action.httpMethod}</Badge>
                    <span className="font-semibold text-foreground">
                      {locale === 'ar' ? action.displayNameAr : action.displayNameEn}
                    </span>
                    <span dir="ltr" className="font-mono text-xs text-muted-foreground">
                      {action.pathTemplate}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant={action.isEnabled ? 'success' : 'outline'}>
                      {action.isEnabled ? t('copilotActionEnabled') : t('copilotActionDisabled')}
                    </Badge>
                    <Badge variant="outline">{RISK_LABELS[action.riskTier][locale]}</Badge>
                    {action.isEnabled &&
                    action.riskTier === ActionRiskTier.Tier0Read &&
                    action.outputAllowlist.length === 0 ? (
                      <Badge variant="outline">
                        {locale === 'ar'
                          ? 'تنبيه: حدّد الحقول المسموحة (outputAllowlist)'
                          : 'Tip: set outputAllowlist'}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={selectedAction?.id === action.id ? 'primary' : 'outline'}
                    onClick={() => onSelectAction(action.id)}
                  >
                    {locale === 'ar' ? 'إعدادات وسياسات' : 'Configure & Policies'}
                  </Button>
                  {canEdit ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleToggleEnabled(action)}
                    >
                      {action.isEnabled ? t('copilotDisableAction') : t('copilotEnableAction')}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {selectedAction && canEdit ? (
        <ActionSettingsEditor
          key={`${selectedAction.id}:${String(selectedAction.version)}`}
          workspaceId={workspaceId}
          systemId={systemId}
          action={selectedAction}
          onUpdated={() => onReloadActions(systemId)}
          onError={onError}
          onSuccess={onSuccess}
        />
      ) : null}

      {selectedAction ? (
        <PolicyRulesPanel
          workspaceId={workspaceId}
          actionId={selectedAction.id}
          canEdit={canEdit}
          onError={onError}
          onSuccess={onSuccess}
        />
      ) : null}

      {selectedAction && canEdit ? (
        <ActionDryRunPanel
          key={selectedAction.id}
          workspaceId={workspaceId}
          systemId={systemId}
          actionId={selectedAction.id}
          onApplyAllowlist={async (fields, rootPath) => {
            onError(null);
            onSuccess(null);
            try {
              await actionStudioApi.updateAction(workspaceId, systemId, selectedAction.id, {
                outputAllowlist: fields,
                ...(rootPath !== null ? { responseRootPath: rootPath } : {}),
                expectedVersion: selectedAction.version,
              });
              await onReloadActions(systemId);
              onSuccess(
                locale === 'ar'
                  ? `تم تحديث الحقول المسموحة (${String(fields.length)} حقل) بنجاح.`
                  : `Saved ${String(fields.length)} allowed output fields.`,
              );
            } catch (err: unknown) {
              onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
            }
          }}
          onError={onError}
        />
      ) : null}

      {canEdit ? (
        <CreateActionCards
          workspaceId={workspaceId}
          systemId={systemId}
          onReloadActions={() => onReloadActions(systemId)}
          onError={onError}
          onSuccess={onSuccess}
        />
      ) : null}
    </div>
  );
}
