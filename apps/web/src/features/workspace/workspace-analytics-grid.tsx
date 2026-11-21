import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CountingNumber } from '@/components/ui/counting-number';
import {
  BoltIcon,
  ChatRoundDotsIcon,
  CpuBoltIcon,
  GlobalIcon,
  NotebookBookmarkIcon,
  RestartIcon,
  StarsMinimalisticIcon,
  TagPriceIcon,
} from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/progress-bar';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';
import { QuickStartJourneyCard } from './quick-start-journey-card';
import { useWorkspaceAnalytics } from './use-workspace-analytics';

interface WorkspaceAnalyticsGridProps {
  workspaceId: string;
}

export function WorkspaceAnalyticsGrid({ workspaceId }: WorkspaceAnalyticsGridProps): ReactElement {
  const { t } = useLocale();
  const { data, loading, failed, windowDays, setWindowDays, reload } =
    useWorkspaceAnalytics(workspaceId);

  const totalReplies = data
    ? data.conversations.aiRepliesWindow + data.conversations.agentRepliesWindow
    : 0;
  const aiRatePct =
    data && totalReplies > 0
      ? Math.round((data.conversations.aiRepliesWindow / totalReplies) * 100)
      : 0;
  const activeConversations = data
    ? data.conversations.openCount + data.conversations.pendingCount
    : 0;

  return (
    <section aria-label={t('analyticsHeading')} className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <StarsMinimalisticIcon aria-hidden="true" className="size-4 text-primary" />
          <h2 className="text-sm font-semibold text-foreground">{t('analyticsHeading')}</h2>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-sm border border-border bg-card p-0.5">
            {([7, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                aria-pressed={windowDays === days}
                onClick={() => setWindowDays(days)}
                className={
                  windowDays === days
                    ? 'rounded-xs bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground transition-colors'
                    : 'rounded-xs px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
                }
              >
                {days === 7 ? t('analyticsWindow7d') : t('analyticsWindow30d')}
              </button>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t('analyticsRefresh')}
            title={t('analyticsRefresh')}
            onClick={reload}
          >
            <RestartIcon aria-hidden="true" className="size-3.5" />
          </Button>
        </div>
      </div>

      {failed ? (
        <Alert variant="error">{t('analyticsLoadError')}</Alert>
      ) : loading && !data ? (
        <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <Card key={idx} className="space-y-3 p-4">
              <div className="repix-skeleton h-3.5 w-28" />
              <div className="repix-skeleton h-8 w-16" />
              <div className="repix-skeleton h-3 w-40" />
            </Card>
          ))}
        </div>
      ) : data ? (
        <>
          {!MESSAGING_CHANNELS_ENABLED ? (
            <QuickStartJourneyCard
              key={workspaceId}
              workspaceId={workspaceId}
              approvedKnowledgeCount={data.knowledge.approvedCount}
              connectedSystemsCount={data.copilot.connectedSystemsCount}
            />
          ) : null}

          <div
            className={
              MESSAGING_CHANNELS_ENABLED
                ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
                : 'grid grid-cols-1 gap-3 sm:grid-cols-2'
            }
          >
            {MESSAGING_CHANNELS_ENABLED ? (
              <>
                <Link to="/app/inbox" className="group block">
                  <Card className="h-full space-y-2.5 p-4 transition-colors group-hover:border-primary/45">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t('analyticsConversationsTitle')}
                      </span>
                      <ChatRoundDotsIcon aria-hidden="true" className="size-4 text-primary" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                        {String(activeConversations)}
                      </span>
                      {data.conversations.unreadConversationsCount > 0 ? (
                        <Badge variant="success">
                          {t('analyticsUnreadLabel').replace(
                            '{count}',
                            String(data.conversations.unreadConversationsCount),
                          )}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {t('analyticsOpenPendingMeta')
                        .replace('{open}', String(data.conversations.openCount))
                        .replace('{pending}', String(data.conversations.pendingCount))
                        .replace('{closed}', String(data.conversations.closedCount))}
                    </p>
                  </Card>
                </Link>

                <Link to="/app/leads" className="group block">
                  <Card className="h-full space-y-2.5 p-4 transition-colors group-hover:border-primary/45">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        {t('analyticsLeadsTitle')}
                      </span>
                      <TagPriceIcon aria-hidden="true" className="size-4 text-primary" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                        {String(data.leads.totalCount)}
                      </span>
                      <Badge variant="outline">
                        {t('analyticsNewLeadsMeta')
                          .replace('{count}', String(data.leads.newInWindowCount))
                          .replace('{days}', String(data.windowDays))}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {t('analyticsLeadsBreakdown')
                        .replace('{qualified}', String(data.leads.qualifiedCount))
                        .replace('{won}', String(data.leads.wonCount))}
                    </p>
                  </Card>
                </Link>
              </>
            ) : null}

            {MESSAGING_CHANNELS_ENABLED ? (
              <Link to="/app/settings/ai" className="group block">
                <Card className="h-full space-y-2.5 p-4 transition-colors group-hover:border-primary/45">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {t('analyticsRepliesTitle')}
                    </span>
                    <CpuBoltIcon aria-hidden="true" className="size-4 text-primary" />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                      {String(totalReplies)}
                    </span>
                    <Badge variant="outline">
                      {t('analyticsAutomationRate').replace('{pct}', String(aiRatePct))}
                    </Badge>
                  </div>
                  <ProgressBar
                    value={data.conversations.aiRepliesWindow}
                    max={Math.max(totalReplies, 1)}
                    label={t('analyticsRepliesTitle')}
                  />
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {t('analyticsRepliesBreakdown')
                      .replace('{ai}', String(data.conversations.aiRepliesWindow))
                      .replace('{agent}', String(data.conversations.agentRepliesWindow))
                      .replace('{inbound}', String(data.conversations.inboundMessagesWindow))}
                  </p>
                </Card>
              </Link>
            ) : (
              <Link to="/app/assistant" className="group relative block">
                <div
                  aria-hidden="true"
                  className="repix-hatched-surface absolute inset-0 rounded-md border border-border/50"
                />
                <Card className="relative h-full space-y-2.5 p-4 transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:border-primary/45 rtl:group-hover:-translate-x-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                      <span className="relative flex size-2 items-center justify-center">
                        <span className="repix-pulse-ring absolute inset-0 rounded-full bg-emerald-500/60" />
                        <span className="size-1.5 rounded-full bg-emerald-500" />
                      </span>
                      <span>{t('analyticsKnowledgeCardTitle')}</span>
                    </span>
                    <CpuBoltIcon aria-hidden="true" className="size-4 text-primary" />
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <CountingNumber
                      value={data.knowledge.approvedCount}
                      className="text-2xl font-bold tracking-tight text-foreground"
                    />
                    <Badge variant="outline">
                      {t('analyticsKnowledgeApprovedLabel').replace(
                        '{count}',
                        String(data.knowledge.approvedCount),
                      )}
                    </Badge>
                  </div>
                  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-500"
                      style={{
                        width: `${String(
                          data.knowledge.approvedCount + data.knowledge.draftCount > 0
                            ? Math.max(
                                12,
                                Math.round(
                                  (data.knowledge.approvedCount /
                                    (data.knowledge.approvedCount + data.knowledge.draftCount)) *
                                    100,
                                ),
                              )
                            : 18,
                        )}%`,
                      }}
                    />
                    <span
                      aria-hidden="true"
                      className="repix-scan-beam pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/55 to-transparent"
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {t('analyticsKnowledgeDraftMeta').replace(
                      '{draft}',
                      String(data.knowledge.draftCount),
                    )}
                  </p>
                </Card>
              </Link>
            )}

            <Link to="/app/copilot" className="group relative block">
              {!MESSAGING_CHANNELS_ENABLED ? (
                <div
                  aria-hidden="true"
                  className="repix-hatched-surface absolute inset-0 rounded-md border border-border/50"
                />
              ) : null}
              <Card
                className={
                  MESSAGING_CHANNELS_ENABLED
                    ? 'h-full space-y-2.5 p-4 transition-colors group-hover:border-primary/45'
                    : 'relative h-full space-y-2.5 p-4 transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:border-primary/45 rtl:group-hover:-translate-x-1'
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t('analyticsCopilotTitle')}
                  </span>
                  <BoltIcon aria-hidden="true" className="size-4 text-primary" />
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <CountingNumber
                    value={data.copilot.executionsWindow}
                    className="text-2xl font-bold tracking-tight text-foreground"
                  />
                  {data.copilot.pendingApprovalsCount > 0 ? (
                    <Badge variant="warning">
                      {t('analyticsApprovalsPending').replace(
                        '{count}',
                        String(data.copilot.pendingApprovalsCount),
                      )}
                    </Badge>
                  ) : (
                    <Badge variant="outline">
                      {t('analyticsExecutionsMeta')
                        .replace('{completed}', String(data.copilot.completedExecutionsWindow))
                        .replace('{total}', String(data.copilot.executionsWindow))}
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {t('analyticsCopilotMeta')
                    .replace('{systems}', String(data.copilot.connectedSystemsCount))
                    .replace('{actions}', String(data.copilot.enabledActionsCount))}
                </p>
              </Card>
            </Link>
          </div>

          <div
            className={
              MESSAGING_CHANNELS_ENABLED
                ? 'grid grid-cols-1 gap-3 md:grid-cols-2'
                : 'grid grid-cols-1 gap-3'
            }
          >
            {MESSAGING_CHANNELS_ENABLED ? (
              <Link
                to="/app/settings/channels"
                className="flex items-center justify-between gap-3 rounded-sm border border-border bg-card px-4 py-2.5 text-xs transition-colors hover:border-primary/45"
              >
                <span className="flex items-center gap-2 font-medium text-foreground">
                  <GlobalIcon aria-hidden="true" className="size-4 text-primary" />
                  <span>
                    {t('analyticsChannelsHealth')
                      .replace('{total}', String(data.channels.connectedCount))
                      .replace('{wa}', String(data.channels.whatsappCount))
                      .replace('{fb}', String(data.channels.messengerCount))}
                  </span>
                </span>
                {data.channels.errorCount > 0 ? (
                  <Badge variant="warning">
                    {t('analyticsChannelsErrorBadge').replace(
                      '{count}',
                      String(data.channels.errorCount),
                    )}
                  </Badge>
                ) : null}
              </Link>
            ) : null}

            <Link
              to="/app/knowledge"
              className="flex items-center justify-between gap-3 rounded-sm border border-border bg-card px-4 py-2.5 text-xs transition-colors hover:border-primary/45"
            >
              <span className="flex items-center gap-2 font-medium text-foreground">
                <NotebookBookmarkIcon aria-hidden="true" className="size-4 text-primary" />
                <span>
                  {t('analyticsKnowledgeHealth')
                    .replace('{approved}', String(data.knowledge.approvedCount))
                    .replace('{draft}', String(data.knowledge.draftCount))}
                </span>
              </span>
            </Link>
          </div>
        </>
      ) : null}
    </section>
  );
}
