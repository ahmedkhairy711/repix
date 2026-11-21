import { TenantRole } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { BoltIcon, ShieldUserIcon } from '@/components/ui/icons';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { StudioTab } from './action-studio-constants';
import { ActionsCatalogTab } from './actions-catalog-tab';
import { ApprovalsTab } from './approvals-tab';
import { AuditTab } from './audit-tab';
import { SystemsTab } from './systems-tab';
import { useActionStudioData } from './use-action-studio-data';

export function ActionStudioPage(): ReactElement {
  const { session } = useAuth();
  const { t, locale } = useLocale();
  const workspace = session?.activeWorkspace ?? null;
  const canEdit = workspace?.role === TenantRole.Owner || workspace?.role === TenantRole.Admin;

  const [tab, setTab] = useState<StudioTab>('systems');
  const data = useActionStudioData(workspace?.id ?? null);

  if (data.loading) {
    return (
      <div className="flex min-h-64 items-center justify-center gap-3">
        <Spinner />
        <span className="text-sm text-muted-foreground">{t('copilotStudioLoading')}</span>
      </div>
    );
  }

  const workspaceId = workspace?.id ?? '';
  const enabledCount = data.actions.filter((a) => a.isEnabled).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 text-start sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <BoltIcon aria-hidden="true" className="size-6 text-primary" />
            <span>{t('copilotStudioTitle')}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('copilotStudioSubtitle')}</p>
        </div>
        {!canEdit ? (
          <Badge variant="outline">
            <ShieldUserIcon aria-hidden="true" className="size-3.5" />
            <span>{t('aiReadOnlyBadge')}</span>
          </Badge>
        ) : null}
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <Badge variant={data.systems.length > 0 ? 'success' : 'outline'}>1</Badge>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              {locale === 'ar' ? 'ربط نظام العميل' : 'Connect External System'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {data.systems.length > 0
                ? locale === 'ar'
                  ? `متصل (${String(data.systems.length)} نظام)`
                  : `Connected (${String(data.systems.length)})`
                : locale === 'ar'
                  ? 'أضف أول نظام للبدء'
                  : 'Register your first system'}
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Badge variant={enabledCount > 0 ? 'success' : 'outline'}>2</Badge>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              {locale === 'ar' ? 'الأكشنز وحجب البيانات' : 'Actions & Allowlist'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {locale === 'ar'
                ? `${String(enabledCount)} مفعّلة من ${String(data.actions.length)}`
                : `${String(enabledCount)} enabled of ${String(data.actions.length)}`}
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <Badge variant={data.systems.length > 0 && enabledCount > 0 ? 'success' : 'outline'}>
            3
          </Badge>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              {locale === 'ar' ? 'التثبيت في نظامك' : 'Embed in Host App'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {locale === 'ar'
                ? 'انسخ كود React SPA أو <script>'
                : 'Copy React SPA or <script> snippet'}
            </p>
          </div>
        </Card>
      </div>

      <SegmentedTabs
        label={t('copilotStudioTitle')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'systems', label: `${t('copilotTabSystems')} (${String(data.systems.length)})` },
          { value: 'actions', label: `${t('copilotTabActions')} (${String(data.actions.length)})` },
          {
            value: 'approvals',
            label: `${t('copilotTabApprovals')} (${String(data.pendingApprovalsCount)})`,
          },
          { value: 'audit', label: locale === 'ar' ? 'سجل النشاط' : 'Activity & Audit' },
        ]}
      />

      {data.errorMsg ? <Alert variant="error">{data.errorMsg}</Alert> : null}
      {data.successMsg ? <Alert variant="success">{data.successMsg}</Alert> : null}

      {tab === 'systems' ? (
        <SystemsTab
          workspaceId={workspaceId}
          canEdit={canEdit}
          systems={data.systems}
          selectedSystem={data.selectedSystem}
          onSelectSystem={data.setSelectedSystemId}
          onReloadWorkspace={() => data.reloadWorkspaceData(workspaceId)}
          onCopy={data.copyToClipboard}
          onError={data.setErrorMsg}
          onSuccess={data.setSuccessMsg}
          onOpenActionsTab={() => setTab('actions')}
        />
      ) : null}

      {tab === 'actions' ? (
        <ActionsCatalogTab
          workspaceId={workspaceId}
          canEdit={canEdit}
          selectedSystem={data.selectedSystem}
          actions={data.actions}
          selectedAction={data.selectedAction}
          onSelectAction={data.setSelectedActionId}
          onReloadActions={(systemId) => data.reloadActions(workspaceId, systemId)}
          onError={data.setErrorMsg}
          onSuccess={data.setSuccessMsg}
        />
      ) : null}

      {tab === 'approvals' ? (
        <ApprovalsTab
          workspaceId={workspaceId}
          canEdit={canEdit}
          approvals={data.approvals}
          onReloadApprovals={() => data.reloadApprovals(workspaceId)}
          onError={data.setErrorMsg}
          onSuccess={data.setSuccessMsg}
        />
      ) : null}

      {tab === 'audit' ? (
        <AuditTab
          workspaceId={workspaceId}
          selectedSystem={data.selectedSystem}
          onError={data.setErrorMsg}
        />
      ) : null}
    </div>
  );
}
