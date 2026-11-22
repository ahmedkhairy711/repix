import {
  WorkspaceStatus,
  type PlatformAdminWorkspaceDto,
  type UpdateTenantSubscriptionInput,
} from '@repix/contracts';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Navigate } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CrownIcon, RestartIcon } from '@/components/ui/icons';
import { SearchInput } from '@/components/ui/search-input';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { platformAdminApi } from './platform-admin-api';
import { PlatformAdminWorkspaceCard } from './platform-admin-workspace-card';

function PlatformAdminSkeleton(): ReactElement {
  return (
    <output aria-busy="true" className="block space-y-4">
      {[0, 1, 2].map((idx) => (
        <Card key={idx} className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <div className="repix-skeleton h-5 w-48 rounded-sm" />
              <div className="repix-skeleton h-3.5 w-72 max-w-full rounded-sm" />
            </div>
            <div className="repix-skeleton h-8 w-24 rounded-sm" />
          </div>
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((c) => (
              <div key={c} className="repix-skeleton h-6 w-20 rounded-sm" />
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-border/60 pt-3">
            <div className="repix-skeleton h-10 w-44 rounded-sm" />
            <div className="flex gap-2">
              <div className="repix-skeleton h-8 w-20 rounded-sm" />
              <div className="repix-skeleton h-8 w-20 rounded-sm" />
            </div>
          </div>
        </Card>
      ))}
    </output>
  );
}

export function PlatformAdminPage(): ReactElement {
  const { session, refreshSession } = useAuth();
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<PlatformAdminWorkspaceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [pendingToggle, setPendingToggle] = useState<PlatformAdminWorkspaceDto | null>(null);

  const loadWorkspaces = useCallback(
    async (queryText: string, signal?: AbortSignal): Promise<void> => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await platformAdminApi.listWorkspaces(queryText, signal);
        if (!signal?.aborted) {
          setItems(res.items);
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!signal?.aborted) {
          setLoadError(err instanceof Error ? err.message : t('platformAdminLoadFailed'));
          setLoading(false);
        }
      }
    },
    [t],
  );

  useEffect(() => {
    if (!session?.isPlatformAdmin) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadWorkspaces(search, controller.signal);
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadWorkspaces, search, session?.isPlatformAdmin]);

  if (!session?.isPlatformAdmin) {
    return <Navigate to="/app" replace />;
  }

  async function handleUpdate(
    workspaceId: string,
    input: UpdateTenantSubscriptionInput,
  ): Promise<void> {
    setBusyId(workspaceId);
    setFeedback(null);
    try {
      const updated = await platformAdminApi.updateSubscription(workspaceId, input);
      setItems((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
      setFeedback({ tone: 'success', text: t('platformAdminUpdateSuccess') });
      if (session?.activeWorkspace?.id === updated.id) {
        await refreshSession();
      }
    } catch {
      setFeedback({ tone: 'error', text: t('platformAdminUpdateFailed') });
    } finally {
      setBusyId(null);
      setPendingToggle(null);
    }
  }

  const isSuspending = pendingToggle?.status !== WorkspaceStatus.Suspended;

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 text-start sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <CrownIcon aria-hidden="true" className="size-6 text-primary" />
            <span>{t('platformAdminTitle')}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('platformAdminSubtitle')}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void loadWorkspaces(search)}
        >
          <RestartIcon aria-hidden="true" className="size-4" />
          <span>{t('platformAdminRefresh')}</span>
        </Button>
      </header>

      <SearchInput
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('platformAdminSearchPlaceholder')}
        aria-label={t('platformAdminSearchPlaceholder')}
      />

      {feedback ? <Alert variant={feedback.tone}>{feedback.text}</Alert> : null}
      {loadError ? <Alert variant="error">{loadError}</Alert> : null}

      {loading ? (
        <PlatformAdminSkeleton />
      ) : items.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          {t('platformAdminEmpty')}
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((workspace) => (
            <PlatformAdminWorkspaceCard
              key={workspace.id}
              workspace={workspace}
              busy={busyId === workspace.id}
              onUpdate={(id, input) => void handleUpdate(id, input)}
              onRequestToggleStatus={setPendingToggle}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={pendingToggle !== null}
        title={
          isSuspending
            ? t('platformAdminConfirmSuspendTitle')
            : t('platformAdminConfirmActivateTitle')
        }
        description={
          isSuspending
            ? t('platformAdminConfirmSuspendDesc')
            : t('platformAdminConfirmActivateDesc')
        }
        confirmLabel={isSuspending ? t('platformAdminSuspendBtn') : t('platformAdminActivateBtn')}
        cancelLabel={t('aiCancel')}
        busy={busyId !== null}
        onConfirm={() => {
          if (!pendingToggle) {
            return;
          }
          void handleUpdate(pendingToggle.id, {
            status: isSuspending ? WorkspaceStatus.Suspended : WorkspaceStatus.Active,
          });
        }}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  );
}
