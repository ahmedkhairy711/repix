import { TenantRole } from '@repix/contracts';
import type { OnboardingStepKey, WorkspaceSummaryDto } from '@repix/contracts';
import { useEffect, useId, useState, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { ConversationFlowFigure } from '@/components/brand/conversation-flow-figure';
import { RepixLogo, RepixMark } from '@/components/brand/repix-logo';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { UserAvatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { CountBadge } from '@/components/ui/count-badge';
import { LtrLine } from '@/components/ui/ltr-line';
import { Drawer } from '@/components/ui/drawer';
import { ProgressBar } from '@/components/ui/progress-bar';
import {
  AltArrowDownIcon,
  ArrowRightIcon,
  BuildingsIcon,
  ChatRoundDotsIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockCircleIcon,
  CloseCircleIcon,
  GlobalIcon,
  HamburgerMenuIcon,
  HomeSmileIcon,
  Logout2Icon,
  RestartIcon,
  NotebookBookmarkIcon,
  UserHandUpIcon,
  UsersGroupRoundedIcon,
} from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useAuth } from '@/features/auth/auth-provider';
import { OpenStatusLabel } from '@/features/business/open-status-label';
import { useOnboardingStatus } from '@/features/business/use-onboarding-status';
import {
  useUnreadAttention,
  useUnreadConversations,
} from '@/features/inbox/use-unread-conversations';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { WorkspaceSwitcher } from './workspace-switcher';

const NAV_ITEMS = [
  { to: '/app', end: true, labelKey: 'navOverview', icon: HomeSmileIcon },
  { to: '/app/inbox', end: false, labelKey: 'navInbox', icon: ChatRoundDotsIcon },
  { to: '/app/leads', end: false, labelKey: 'navLeads', icon: UserHandUpIcon },
  { to: '/app/knowledge', end: false, labelKey: 'navKnowledge', icon: NotebookBookmarkIcon },
  { to: '/app/team', end: false, labelKey: 'navTeam', icon: UsersGroupRoundedIcon },
  { to: '/app/settings/business', end: false, labelKey: 'navBusiness', icon: BuildingsIcon },
] as const;

const DESKTOP_NAV_QUERY = '(min-width: 64rem)';

const ROLE_LABEL_KEYS: Record<TenantRole, MessageKey> = {
  owner: 'roleOwner',
  admin: 'roleAdmin',
  agent: 'roleAgent',
};

function SideNavContent({
  fullName,
  email,
  avatarUrl,
  onNavigate,
  closeAction,
  footerActions,
  unreadCount,
  roleLabel,
  workspaceName,
}: {
  unreadCount: number;
  roleLabel: string;
  workspaceName: string;
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  onNavigate?: () => void;
  closeAction?: ReactElement;
  footerActions?: ReactElement;
}): ReactElement {
  const { t } = useLocale();
  const accountId = useId();
  const [accountOpen, setAccountOpen] = useState(false);

  return (
    <div className="flex h-full flex-col justify-between p-4 text-start">
      <div>
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/app"
            aria-label={t('navOverview')}
            onClick={onNavigate}
            className="inline-block rounded-xs p-2"
          >
            <RepixLogo variant="inverted" animate="entrance" className="h-9" decorative />
          </Link>
          {closeAction}
        </div>

        <nav aria-label={t('workspaceNavLabel')} className="mt-6 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => {
                  haptic('selection');
                  onNavigate?.();
                }}
                className={({ isActive }) =>
                  cn(
                    'repix-press flex min-h-11 items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors duration-(--duration-base)',
                    isActive
                      ? 'bg-white/12 text-white'
                      : 'text-slate-300 hover:bg-white/8 hover:text-white',
                  )
                }
              >
                <Icon aria-hidden="true" className="repix-icon-pop size-5 shrink-0" />
                <span className="truncate">{t(item.labelKey)}</span>
                {item.to === '/app/inbox' && unreadCount > 0 ? (
                  <CountBadge
                    count={unreadCount}
                    label={t('unreadConversationsLabel')}
                    className="ms-auto"
                  />
                ) : null}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 px-1 pt-4">
        {accountOpen ? (
          <dl id={accountId} className="repix-pop space-y-2 rounded-sm bg-white/8 p-3 text-xs">
            <div>
              <dt className="text-slate-300">{t('accountEmailLabel')}</dt>
              <dd className="mt-0.5 font-medium text-white">
                <LtrLine>{email}</LtrLine>
              </dd>
            </div>
            <div>
              <dt className="text-slate-300">{t('accountWorkspaceLabel')}</dt>
              <dd className="mt-0.5 truncate font-medium text-white">{workspaceName}</dd>
            </div>
          </dl>
        ) : null}
        <button
          type="button"
          aria-expanded={accountOpen}
          aria-controls={accountId}
          onClick={() => {
            haptic('tap');
            setAccountOpen((open) => !open);
          }}
          className="repix-press flex w-full items-center gap-2.5 rounded-sm p-1 text-start transition-colors duration-(--duration-base) hover:bg-white/8"
        >
          <UserAvatar fullName={fullName} avatarUrl={avatarUrl} size="md" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-white">{fullName}</span>
            <span className="block truncate text-xs text-slate-300">{roleLabel}</span>
          </span>
          <AltArrowDownIcon
            aria-hidden="true"
            className={cn(
              'size-4 shrink-0 text-slate-300 transition-transform duration-(--duration-base)',
              accountOpen ? 'rotate-0' : 'rotate-180',
            )}
          />
        </button>
        {footerActions}
      </div>
    </div>
  );
}

export function WorkspaceLayout(): ReactElement | null {
  const { session, logout, switchWorkspace } = useAuth();
  const { toggleLocale, t } = useLocale();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [signingOut, setSigningOut] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const unreadCount = useUnreadConversations(session?.activeWorkspace?.id ?? '');
  useUnreadAttention(unreadCount, t('notifyNewMessageTitle'), t('notifyNewMessageBody'));

  // The drawer only exists below the desktop layout, so widening the window closes it.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const query = window.matchMedia(DESKTOP_NAV_QUERY);
    function handleChange(event: MediaQueryListEvent): void {
      if (event.matches) {
        setMenuOpen(false);
      }
    }
    query.addEventListener('change', handleChange);
    return () => {
      query.removeEventListener('change', handleChange);
    };
  }, []);

  const activeWorkspace = session?.activeWorkspace;
  if (!session || !activeWorkspace) {
    return null;
  }

  async function handleSignOut(): Promise<void> {
    setSigningOut(true);
    try {
      await logout();
      await navigate('/login');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh w-full gap-3 bg-background p-3 text-foreground lg:gap-4">
      <aside className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-60 shrink-0 rounded-xl bg-sidebar text-sidebar-foreground lg:block">
        <SideNavContent
          unreadCount={unreadCount}
          roleLabel={t(ROLE_LABEL_KEYS[activeWorkspace.role])}
          workspaceName={activeWorkspace.name}
          fullName={session.user.fullName}
          email={session.user.email}
          avatarUrl={session.user.avatarUrl}
        />
      </aside>

      <Drawer open={menuOpen} label={t('workspaceNavLabel')} onClose={() => setMenuOpen(false)}>
        <SideNavContent
          unreadCount={unreadCount}
          roleLabel={t(ROLE_LABEL_KEYS[activeWorkspace.role])}
          workspaceName={activeWorkspace.name}
          fullName={session.user.fullName}
          email={session.user.email}
          avatarUrl={session.user.avatarUrl}
          onNavigate={() => setMenuOpen(false)}
          closeAction={
            <button
              type="button"
              aria-label={t('closeMenu')}
              onClick={() => {
                haptic('tap');
                setMenuOpen(false);
              }}
              className="repix-press inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-slate-300 transition-colors duration-(--duration-base) hover:bg-white/8 hover:text-white"
            >
              <CloseCircleIcon aria-hidden="true" className="size-6" />
            </button>
          }
          footerActions={
            <div className="flex items-center gap-1.5 sm:hidden">
              <ThemeToggleButton />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleLocale}
                aria-label={t('switchLanguage')}
              >
                <span>{t('switchLanguage')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={signingOut}
                aria-label={signingOut ? t('signingOut') : t('signOutButton')}
                className="ms-auto w-9 px-0"
                onClick={() => {
                  void handleSignOut();
                }}
              >
                {signingOut ? (
                  <Spinner />
                ) : (
                  <Logout2Icon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                )}
              </Button>
            </div>
          }
        />
      </Drawer>

      <div className="flex min-w-0 flex-1 flex-col gap-3 lg:gap-4">
        <header className="rounded-lg border border-border/70 bg-card p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                aria-label={t('openMenu')}
                aria-expanded={menuOpen}
                onClick={() => {
                  haptic('tap');
                  setMenuOpen(true);
                }}
                className="repix-press inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-foreground transition-colors duration-(--duration-base) hover:bg-muted lg:hidden"
              >
                <HamburgerMenuIcon aria-hidden="true" className="size-6" />
              </button>
              <Link
                to="/app"
                aria-label={t('navOverview')}
                className="block shrink-0 rounded-xs lg:hidden"
              >
                <RepixMark className="h-7 sm:h-8" decorative />
              </Link>
              <WorkspaceSwitcher
                activeWorkspace={activeWorkspace}
                workspaces={session.workspaces}
                onSwitchWorkspace={switchWorkspace}
              />
            </div>

            <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
              <ThemeToggleButton />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleLocale}
                aria-label={t('switchLanguage')}
              >
                <GlobalIcon aria-hidden="true" className="repix-icon-spin size-4" />
                <span>{t('switchLanguage')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={signingOut}
                aria-label={signingOut ? t('signingOut') : t('signOutButton')}
                onClick={() => {
                  void handleSignOut();
                }}
              >
                {signingOut ? (
                  <Spinner />
                ) : (
                  <Logout2Icon aria-hidden="true" className="size-4 rtl:-scale-x-100" />
                )}
                <span>{signingOut ? t('signingOut') : t('signOutButton')}</span>
              </Button>
            </div>
          </div>
        </header>

        <main key={pathname} className="repix-enter w-full max-w-6xl flex-1 pb-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

interface StepMeta {
  titleKey: MessageKey;
  descKey: MessageKey;
  icon: typeof HomeSmileIcon;
  to: string;
}

const STEP_META: Record<OnboardingStepKey, StepMeta> = {
  profile: {
    titleKey: 'stepProfileTitle',
    descKey: 'stepProfileDesc',
    icon: BuildingsIcon,
    to: '/app/settings/business',
  },
  hours: {
    titleKey: 'stepHoursTitle',
    descKey: 'stepHoursDesc',
    icon: ClockCircleIcon,
    to: '/app/settings/business#hours',
  },
  team: {
    titleKey: 'stepTeamTitle',
    descKey: 'stepTeamDesc',
    icon: UsersGroupRoundedIcon,
    to: '/app/team',
  },
  channels: {
    titleKey: 'stepChannelsTitle',
    descKey: 'stepChannelsDesc',
    icon: ChatRoundDotsIcon,
    to: '',
  },
  knowledge: {
    titleKey: 'stepKnowledgeTitle',
    descKey: 'stepKnowledgeDesc',
    icon: NotebookBookmarkIcon,
    to: '/app/knowledge',
  },
};

export function WorkspaceOverviewPage(): ReactElement | null {
  const { session } = useAuth();
  const { t } = useLocale();
  const [retrySeed, setRetrySeed] = useState(0);
  const activeWorkspace = session?.activeWorkspace;

  if (!session || !activeWorkspace) {
    return null;
  }

  return (
    <OverviewContent
      key={`${activeWorkspace.id}:${String(retrySeed)}`}
      workspace={activeWorkspace}
      t={t}
      onRetry={() => setRetrySeed((seed) => seed + 1)}
    />
  );
}

function OverviewContent({
  workspace,
  t,
  onRetry,
}: {
  workspace: WorkspaceSummaryDto;
  t: (key: MessageKey) => string;
  onRetry: () => void;
}): ReactElement {
  const { status, failed } = useOnboardingStatus(workspace.id);

  const canEdit = workspace.role === TenantRole.Owner || workspace.role === TenantRole.Admin;
  const nextStep = status?.steps.find((step) => step.status === 'todo');
  const isComplete = status !== null && status.doneCount === status.availableCount;
  const nextMeta = nextStep ? STEP_META[nextStep.key] : null;
  const progressPercent =
    status && status.availableCount > 0
      ? Math.round((status.doneCount / status.availableCount) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-5 lg:gap-4">
      <section className="flex flex-col justify-between gap-10 rounded-lg bg-navy-950 p-6 text-start text-white sm:p-8 lg:col-span-2">
        <div>
          <p className="truncate text-sm font-medium text-slate-300">{workspace.name}</p>
          <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-tight text-balance">
            {t('workspaceReadyHeading')}
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300">
            {isComplete ? t('onboardingCompleteBody') : t('workspaceReadyBody')}
          </p>
          {status?.workingHours ? (
            <OpenStatusLabel
              hours={status.workingHours}
              timezone={workspace.timezone}
              className="mt-4 text-slate-300"
            />
          ) : null}
        </div>

        <ConversationFlowFigure
          label={t('heroFigureLabel')}
          markVariant="inverted"
          className="repix-flow mx-auto max-w-sm"
        />

        {canEdit && nextMeta ? (
          <Link
            to={nextMeta.to}
            onClick={() => haptic('tap')}
            className={cn(
              buttonVariants({ variant: 'primary', size: 'lg' }),
              'h-auto min-h-12 self-start bg-white py-2 text-navy-950 dark:bg-white dark:text-navy-950',
            )}
          >
            <span>{t(nextMeta.titleKey)}</span>
            <ArrowRightIcon
              aria-hidden="true"
              className="repix-icon-nudge size-5 shrink-0 rtl:-scale-x-100"
            />
          </Link>
        ) : null}
      </section>

      <Card className="lg:col-span-3">
        <CardHeader>
          <CardTitle>{t('onboardingHeading')}</CardTitle>
          {status ? (
            <p className="text-sm font-semibold text-primary tabular-nums">
              <bdi dir="ltr">{`${String(progressPercent)}%`}</bdi>
            </p>
          ) : null}
        </CardHeader>
        {status ? (
          <div className="mt-3 space-y-2">
            <ProgressBar
              value={status.doneCount}
              max={status.availableCount}
              label={t('onboardingHeading')}
            />
            <p className="text-xs text-muted-foreground tabular-nums">
              {t('onboardingProgress')
                .replace('{done}', String(status.doneCount))
                .replace('{total}', String(status.availableCount))}
            </p>
          </div>
        ) : null}

        {failed ? (
          <div className="mt-4 space-y-3">
            <Alert variant="error">{t('onboardingLoadError')}</Alert>
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              <RestartIcon aria-hidden="true" className="repix-icon-spin size-4" />
              <span>{t('retryAction')}</span>
            </Button>
          </div>
        ) : !status ? (
          <div aria-hidden="true" className="mt-4 space-y-5">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center gap-3.5">
                <div className="repix-skeleton size-10 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="repix-skeleton h-3.5 w-48 max-w-full" />
                  <div className="repix-skeleton h-3 w-64 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <ol className="repix-enter-list mt-5">
            {status.steps.map((step, index) => {
              const meta = STEP_META[step.key];
              const isNext = step.key === nextStep?.key;
              const isLast = index === status.steps.length - 1;
              const Icon = meta.icon;
              return (
                <li key={step.key} className="relative flex gap-4 pb-6 last:pb-0">
                  {/* The connector runs from this marker to the next; it is filled once this step is done. */}
                  {isLast ? null : (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute start-[1.1875rem] top-11 bottom-1 w-0.5 rounded-pill',
                        step.status === 'done' ? 'bg-primary' : 'bg-border',
                      )}
                    />
                  )}

                  <span
                    className={cn(
                      'relative inline-flex size-10 shrink-0 items-center justify-center rounded-pill text-sm font-semibold tabular-nums transition-colors duration-(--duration-base)',
                      step.status === 'done' && 'bg-primary text-primary-foreground',
                      isNext && 'repix-step-current bg-secondary text-primary ring-2 ring-primary',
                      step.status === 'todo' &&
                        !isNext &&
                        'border-2 border-border text-muted-foreground',
                      step.status === 'coming_soon' &&
                        'border-2 border-dashed border-border text-muted-foreground',
                    )}
                  >
                    {step.status === 'done' ? (
                      <CheckIcon aria-hidden="true" className="repix-icon-success size-5" />
                    ) : step.status === 'coming_soon' ? (
                      <Icon aria-hidden="true" className="size-5" />
                    ) : (
                      <span aria-hidden="true">{index + 1}</span>
                    )}
                  </span>

                  <div
                    className={cn(
                      'min-w-0 flex-1 pt-1',
                      isNext && 'rounded-md border border-primary/20 bg-accent p-4 pt-3',
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p
                        className={cn(
                          'text-sm font-semibold',
                          step.status === 'coming_soon'
                            ? 'text-muted-foreground'
                            : 'text-foreground',
                          step.status === 'done' && 'text-muted-foreground',
                        )}
                      >
                        {t(meta.titleKey)}
                      </p>
                      {step.status === 'done' ? (
                        <Badge variant="success" className="shrink-0">
                          <CheckCircleIcon aria-hidden="true" className="size-3.5" />
                          {t('setupDoneLabel')}
                        </Badge>
                      ) : step.status === 'coming_soon' ? (
                        <Badge variant="outline" className="shrink-0">
                          <ClockCircleIcon aria-hidden="true" className="size-3.5" />
                          {t('setupLaterLabel')}
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{t(meta.descKey)}</p>

                    {isNext && canEdit ? (
                      <Link
                        to={meta.to}
                        onClick={() => haptic('tap')}
                        className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'mt-3')}
                      >
                        <span>{t('onboardingStartStep')}</span>
                        <ArrowRightIcon
                          aria-hidden="true"
                          className="repix-icon-nudge size-4 rtl:-scale-x-100"
                        />
                      </Link>
                    ) : null}
                    {step.status === 'todo' && !isNext && canEdit ? (
                      <Link
                        to={meta.to}
                        onClick={() => haptic('tap')}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        <span>{t('onboardingStartStep')}</span>
                        <ArrowRightIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
                      </Link>
                    ) : null}
                    {step.status === 'todo' && !canEdit ? (
                      <p className="mt-1.5 text-xs font-medium text-muted-foreground">
                        {t('onboardingNotStarted')}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}

export const WorkspaceShellPage = WorkspaceLayout;
