import type { LeadListDto, LeadStatus } from '@repix/contracts';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Link } from 'react-router';
import { ConversationFlowFigure } from '@/components/brand/conversation-flow-figure';
import { Alert } from '@/components/ui/alert';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListIcon, RestartIcon } from '@/components/ui/icons';
import { SegmentedTabs, type SegmentedTabOption } from '@/components/ui/segmented-tabs';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';
import { leadsApi } from './leads-api';
import {
  LEAD_STATUS_BADGES,
  LEAD_STATUS_ICONS,
  LEAD_STATUS_KEYS,
  LEAD_STATUS_ORDER,
} from './lead-status';

const ALL = 'all';

function displayName(lead: LeadListDto['items'][number]): string {
  const { displayName: name, externalContactId } = lead.contact;
  return name ?? (/^\d+$/.test(externalContactId) ? `+${externalContactId}` : externalContactId);
}

export function LeadsPage(): ReactElement | null {
  const { session } = useAuth();
  const workspace = session?.activeWorkspace;
  if (!workspace) {
    return null;
  }
  return <LeadsContent key={workspace.id} workspaceId={workspace.id} />;
}

function LeadsContent({ workspaceId }: { workspaceId: string }): ReactElement {
  const { locale, t } = useLocale();
  const [status, setStatus] = useState<LeadStatus | null>(null);
  const [state, setState] = useState<{ key: string; data: LeadListDto | null } | null>(null);
  const reloadRef = useRef<(() => void) | null>(null);
  const key = status ?? 'all';

  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const data = await leadsApi.list(workspaceId, status, controller.signal);
        if (!controller.signal.aborted) {
          setState({ key, data });
        }
      } catch {
        if (!controller.signal.aborted) {
          setState({ key, data: null });
        }
      }
    }
    reloadRef.current = () => {
      void load();
    };
    void load();
    return () => {
      controller.abort();
      reloadRef.current = null;
    };
  }, [workspaceId, status, key]);

  const ready = state?.key === key ? state : null;
  const filter: LeadStatus | typeof ALL = status ?? ALL;
  const tabs: SegmentedTabOption<LeadStatus | typeof ALL>[] = [
    { value: ALL, label: t('leadsAll'), icon: ListIcon },
    ...LEAD_STATUS_ORDER.map((value) => ({
      value,
      label: t(LEAD_STATUS_KEYS[value]),
      icon: LEAD_STATUS_ICONS[value],
    })),
  ];
  const updatedFormat = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold text-foreground">{t('leadsTitle')}</h1>

      <SegmentedTabs
        layout="scroll"
        label={t('leadsFilterLabel')}
        value={filter}
        options={tabs}
        onChange={(next) => setStatus(next === ALL ? null : next)}
      />

      <Card className="p-2">
        {!ready ? (
          <ul aria-hidden="true" className="space-y-1">
            {[0, 1, 2].map((row) => (
              <li key={row} className="flex items-center gap-3 px-3 py-3">
                <span className="repix-skeleton size-9 shrink-0 rounded-pill" />
                <span className="flex-1 space-y-2">
                  <span className="repix-skeleton block h-3 w-1/3" />
                  <span className="repix-skeleton block h-3 w-1/2" />
                </span>
              </li>
            ))}
          </ul>
        ) : !ready.data ? (
          <div className="space-y-3 p-3">
            <Alert variant="error">{t('leadsLoadError')}</Alert>
            <Button type="button" variant="outline" size="sm" onClick={() => reloadRef.current?.()}>
              <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('retryAction')}</span>
            </Button>
          </div>
        ) : ready.data.items.length === 0 ? (
          <div className="px-3 py-8 text-center">
            {status ? null : (
              <ConversationFlowFigure
                label={t('heroFigureLabel')}
                className="repix-flow-surface mx-auto mb-2 w-52"
              />
            )}
            <p className="text-sm font-semibold text-foreground">
              {t(status ? 'leadsEmptyFilteredTitle' : 'leadsEmptyTitle')}
            </p>
            {status ? null : (
              <>
                <p className="mt-1 text-sm text-muted-foreground">{t('leadsEmptyDesc')}</p>
                <Link
                  to="/app/inbox"
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'mt-4')}
                >
                  {t('leadsOpenInbox')}
                </Link>
              </>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {ready.data.items.map((lead) => {
              const name = displayName(lead);
              return (
                <li key={lead.id}>
                  <Link
                    to={`/app/inbox?c=${encodeURIComponent(lead.conversationId)}&lead=1`}
                    className="repix-press flex items-center gap-3 rounded-sm px-3 py-3 transition-colors duration-(--duration-base) hover:bg-muted"
                  >
                    <UserAvatar fullName={lead.contact.displayName ?? name.replace(/^\+/, '')} />
                    <span className="min-w-0 flex-1">
                      {/* Flex rows keep each line at the start edge while the text keeps its own direction. */}
                      <span className="flex">
                        <span
                          dir={lead.contact.displayName ? 'auto' : 'ltr'}
                          className="truncate text-sm font-semibold text-foreground"
                        >
                          {name}
                        </span>
                      </span>
                      <span className="flex">
                        <span dir="auto" className="truncate text-sm text-muted-foreground">
                          {lead.interest ?? t('leadNoInterest')}
                        </span>
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={LEAD_STATUS_BADGES[lead.status]}>
                        {t(LEAD_STATUS_KEYS[lead.status])}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        <span className="sr-only">{t('leadsUpdatedLabel')} </span>
                        {updatedFormat.format(new Date(lead.updatedAt))}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
