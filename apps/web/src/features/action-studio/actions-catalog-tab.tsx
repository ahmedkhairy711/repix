import { ActionRiskTier } from '@repix/contracts';
import type { ActionDefinitionDto, ExternalSystemDto } from '@repix/contracts';
import { useMemo, useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { AddCircleIcon, BoltIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { ActionDryRunPanel } from './action-dry-run-panel';
import { ActionSettingsEditor } from './action-settings-editor';
import { actionStudioApi } from './action-studio-api';
import { RISK_LABELS } from './action-studio-constants';
import { ActionsListSkeleton } from './action-studio-skeleton';
import { CreateActionCards } from './create-action-cards';
import { PolicyRulesPanel } from './policy-rules-panel';

type InspectorTab = 'settings' | 'dryrun' | 'policies';

interface ActionsCatalogTabProps {
  workspaceId: string;
  canEdit: boolean;
  selectedSystem: ExternalSystemDto | null;
  actions: ActionDefinitionDto[];
  loadingActions?: boolean;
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
  loadingActions = false,
  selectedAction,
  onSelectAction,
  onReloadActions,
  onError,
  onSuccess,
}: ActionsCatalogTabProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const [actionSearch, setActionSearch] = useState('');
  const [bulkToggling, setBulkToggling] = useState(false);
  const [showImporter, setShowImporter] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('settings');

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
  const importerVisible = canEdit && (actions.length === 0 || showImporter);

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
        isAr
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
      onSuccess(isAr ? 'تم تحديث حالة الأداة بنجاح.' : 'Action updated.');
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    }
  };

  return (
    <div className="space-y-6">
      {/* When no actions exist yet, surface Smart Action Discovery right at the top! */}
      {importerVisible ? (
        <CreateActionCards
          workspaceId={workspaceId}
          systemId={systemId}
          onReloadActions={async () => {
            await onReloadActions(systemId);
            setShowImporter(false);
          }}
          onError={onError}
          onSuccess={onSuccess}
        />
      ) : null}

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardHeader className="p-0">
            <CardTitle className="text-base">
              {t('copilotActionsListTitle')} — {selectedSystem.name}
            </CardTitle>
          </CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            {actions.length > 0 ? (
              <Input
                value={actionSearch}
                onChange={(e) => setActionSearch(e.target.value)}
                placeholder={isAr ? 'ابحث بالاسم أو المسار…' : 'Search by name or path…'}
                className="w-52"
              />
            ) : null}
            {canEdit && actions.length > 0 ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={bulkToggling}
                  onClick={() => void handleBulkEnableReads()}
                >
                  {bulkToggling ? <Spinner /> : <BoltIcon aria-hidden="true" className="size-4" />}
                  <span>{isAr ? 'تفعيل القراءات الآمنة' : 'Enable Read Actions'}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={showImporter ? 'outline' : 'primary'}
                  onClick={() => setShowImporter((prev) => !prev)}
                >
                  <AddCircleIcon aria-hidden="true" className="size-4" />
                  <span>
                    {showImporter
                      ? isAr
                        ? 'إخفاء الاستيراد'
                        : 'Hide importer'
                      : isAr
                        ? 'استيراد / إضافة أدوات'
                        : 'Import / Add Actions'}
                  </span>
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {loadingActions ? (
          <ActionsListSkeleton />
        ) : actions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('copilotNoActionsYet')}</p>
        ) : filteredActions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {isAr ? 'لا توجد أدوات مطابقة للبحث.' : 'No actions match your search.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {filteredActions.map((action) => {
              const isSelected = selectedAction?.id === action.id;
              return (
                <div
                  key={action.id}
                  className={
                    isSelected
                      ? 'flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary bg-primary/[0.03] p-3.5'
                      : 'flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3.5'
                  }
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{action.httpMethod}</Badge>
                      <span className="font-semibold text-foreground">
                        {isAr ? action.displayNameAr : action.displayNameEn}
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
                        <Badge variant="warning">
                          {isAr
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
                      variant={isSelected ? 'primary' : 'outline'}
                      onClick={() => onSelectAction(action.id)}
                    >
                      {isAr ? 'إعدادات وسياسات' : 'Configure & Policies'}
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
              );
            })}
          </div>
        )}
      </Card>

      {/* Focused 3-Tab Inspector for Selected Action */}
      {selectedAction ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">
              {isAr ? 'إدارة الأداة المحددة:' : 'Selected action:'}{' '}
              <span className="text-primary">
                {isAr ? selectedAction.displayNameAr : selectedAction.displayNameEn}
              </span>
            </h3>
            <SegmentedTabs
              label={isAr ? 'أقسام الأداة المحددة' : 'Selected action sections'}
              value={inspectorTab}
              onChange={setInspectorTab}
              options={[
                { value: 'settings', label: isAr ? 'الإعدادات والحقول' : 'Settings & Fields' },
                { value: 'dryrun', label: isAr ? 'تجربة حية (Dry-Run)' : 'Live Dry-Run' },
                { value: 'policies', label: isAr ? 'سياسات الموافقة' : 'Approval Policies' },
              ]}
            />
          </div>

          {inspectorTab === 'settings' && canEdit ? (
            <ActionSettingsEditor
              key={`${selectedAction.id}:${String(selectedAction.version)}`}
              workspaceId={workspaceId}
              systemId={systemId}
              action={selectedAction}
              onUpdated={() => onReloadActions(systemId)}
              onOpenDryRun={() => setInspectorTab('dryrun')}
              onError={onError}
              onSuccess={onSuccess}
            />
          ) : null}

          {inspectorTab === 'dryrun' && canEdit ? (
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
                    isAr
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

          {inspectorTab === 'policies' || !canEdit ? (
            <PolicyRulesPanel
              workspaceId={workspaceId}
              action={selectedAction}
              canEdit={canEdit}
              onError={onError}
              onSuccess={onSuccess}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
