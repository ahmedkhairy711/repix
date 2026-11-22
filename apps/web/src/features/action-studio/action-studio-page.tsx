import { TenantRole } from '@repix/contracts';
import { useState, type ReactElement } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { BoltIcon, CheckCircleIcon, RestartIcon, ShieldUserIcon } from '@/components/ui/icons';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import type { StudioTab } from './action-studio-constants';
import { ActionStudioSkeleton } from './action-studio-skeleton';
import { ActionsCatalogTab } from './actions-catalog-tab';
import { ApprovalsTab } from './approvals-tab';
import { AuditTab } from './audit-tab';
import { CopilotVisualGuide } from './copilot-visual-guide';
import { SystemsTab } from './systems-tab';
import { useActionStudioData } from './use-action-studio-data';

const INTEGRATION_GUIDE_ID = 'copilot-integration-guide';

export function ActionStudioPage(): ReactElement {
  const { session } = useAuth();
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const workspace = session?.activeWorkspace ?? null;
  const canEdit = workspace?.role === TenantRole.Owner || workspace?.role === TenantRole.Admin;

  const [tab, setTab] = useState<StudioTab>('systems');
  const [guideOverride, setGuideOverride] = useState<boolean | null>(null);
  const data = useActionStudioData(workspace?.id ?? null);

  if (data.loading) {
    return <ActionStudioSkeleton />;
  }

  if (data.loadError) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
        <Alert variant="error">{data.loadError}</Alert>
        <Button type="button" variant="outline" onClick={data.triggerReload}>
          <RestartIcon aria-hidden="true" className="size-4" />
          <span>{t('aiRetry')}</span>
        </Button>
      </div>
    );
  }

  const workspaceId = workspace?.id ?? '';
  const enabledCount = data.actions.filter((a) => a.isEnabled).length;
  const step1Done = data.systems.length > 0;
  const step2Done = enabledCount > 0;
  const step3Done = step1Done && step2Done;
  const isGuideExpanded = guideOverride ?? !step3Done;

  const scrollToIntegrationGuide = (): void => {
    setTab('systems');
    window.setTimeout(() => {
      document.getElementById(INTEGRATION_GUIDE_ID)?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
  };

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
        <div className="flex flex-wrap items-center gap-2">
          {data.selectedSystem ? (
            <Badge variant="primary">
              <CheckCircleIcon aria-hidden="true" className="size-3.5" />
              <span>{data.selectedSystem.name}</span>
            </Badge>
          ) : null}
          {!canEdit ? (
            <Badge variant="outline">
              <ShieldUserIcon aria-hidden="true" className="size-3.5" />
              <span>{t('aiReadOnlyBadge')}</span>
            </Badge>
          ) : null}
        </div>
      </header>

      {/* Interactive 3-Step Journey Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setTab('systems')}
          className={cn(
            'flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-4 text-start transition-colors hover:border-primary/50',
            tab === 'systems' ? 'border-primary ring-1 ring-primary/25' : 'border-border',
          )}
        >
          <Badge variant={step1Done ? 'success' : 'outline'}>
            {step1Done ? <CheckCircleIcon aria-hidden="true" className="size-3.5" /> : '1'}
          </Badge>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              {isAr ? '١. ربط نظام الـ CRM' : '1. Connect External System'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {step1Done
                ? isAr
                  ? `متصل (${String(data.systems.length)} نظام)`
                  : `Connected (${String(data.systems.length)})`
                : isAr
                  ? 'أضف أول نظام للبدء'
                  : 'Register your first system'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setTab('actions')}
          className={cn(
            'flex cursor-pointer items-center gap-3 rounded-lg border bg-card p-4 text-start transition-colors hover:border-primary/50',
            tab === 'actions' ? 'border-primary ring-1 ring-primary/25' : 'border-border',
          )}
        >
          <Badge variant={step2Done ? 'success' : 'outline'}>
            {step2Done ? <CheckCircleIcon aria-hidden="true" className="size-3.5" /> : '2'}
          </Badge>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              {isAr ? '٢. الأكشنز وحجب البيانات' : '2. Actions & Allowlist'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {isAr
                ? `${String(enabledCount)} مفعّلة من ${String(data.actions.length)}`
                : `${String(enabledCount)} enabled of ${String(data.actions.length)}`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={scrollToIntegrationGuide}
          className="flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-4 text-start transition-colors hover:border-primary/50"
        >
          <Badge variant={step3Done ? 'success' : 'outline'}>
            {step3Done ? <CheckCircleIcon aria-hidden="true" className="size-3.5" /> : '3'}
          </Badge>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              {isAr ? '٣. التثبيت في نظامك' : '3. Embed in Host App'}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {isAr ? 'إضافة Chrome أو كود التضمين' : 'Chrome Extension or embed snippet'}
            </p>
          </div>
        </button>
      </div>

      {/* Visual Safety & Workflow Diagram for Non-Technical Users */}
      <CopilotVisualGuide
        expanded={isGuideExpanded}
        onToggle={() => setGuideOverride(!isGuideExpanded)}
      />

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
          { value: 'audit', label: isAr ? 'سجل النشاط' : 'Activity & Audit' },
        ]}
      />

      {data.errorMsg ? <Alert variant="error">{data.errorMsg}</Alert> : null}
      {data.successMsg ? <Alert variant="success">{data.successMsg}</Alert> : null}

      {tab === 'systems' ? (
        <SystemsTab
          workspaceId={workspaceId}
          canEdit={canEdit}
          systems={data.systems}
          maxSystems={workspace?.entitlements?.maxExternalSystems}
          selectedSystem={data.selectedSystem}
          guideSectionId={INTEGRATION_GUIDE_ID}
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
          loadingActions={data.loadingActions}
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
