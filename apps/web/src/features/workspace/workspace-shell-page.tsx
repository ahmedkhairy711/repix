import { TenantRole } from '@repix/contracts';
import type { OnboardingStepKey, WorkspaceSummaryDto } from '@repix/contracts';
import { useEffect, useState, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { RepixLogo, RepixMark } from '@/components/brand/repix-logo';
import { Alert } from '@/components/ui/alert';
import { UserAvatar } from '@/components/ui/avatar';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import {
  ArrowRightIcon,
  BuildingsIcon,
  ChatRoundDotsIcon,
  CheckCircleIcon,
  ClockCircleIcon,
  CloseCircleIcon,
  GlobalIcon,
  HamburgerMenuIcon,
  HomeSmileIcon,
  Logout2Icon,
  RestartIcon,
  StarsMinimalisticIcon,
  UsersGroupRoundedIcon,
} from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useAuth } from '@/features/auth/auth-provider';
import { OpenStatusLabel } from '@/features/business/open-status-label';
import { useOnboardingStatus } from '@/features/business/use-onboarding-status';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { WorkspaceSwitcher } from './workspace-switcher';

const NAV_ITEMS = [
  { to: '/app', end: true, labelKey: 'navOverview', icon: HomeSmileIcon },
  { to: '/app/team', end: false, labelKey: 'navTeam', icon: UsersGroupRoundedIcon },
  { to: '/app/settings/business', end: false, labelKey: 'navBusiness', icon: BuildingsIcon },
] as const;

const DESKTOP_NAV_QUERY = '(min-width: 64rem)';

function SideNavContent({
  fullName,
  email,
  avatarUrl,
  onNavigate,
  closeAction,
  footerActions,
}: {
  fullName: string;
  email: string;
  avatarUrl?: string | null;
  onNavigate?: () => void;
  closeAction?: ReactElement;
  footerActions?: ReactElement;
}): ReactElement {
  const { t } = useLocale();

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
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 px-1 pt-4">
        <div className="flex items-center gap-2.5">
          <UserAvatar fullName={fullName} avatarUrl={avatarUrl} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{fullName}</p>
            <p className="truncate text-xs text-slate-300" dir="ltr">
              {email}
            </p>
          </div>
        </div>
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
          fullName={session.user.fullName}
          email={session.user.email}
          avatarUrl={session.user.avatarUrl}
        />
      </aside>

      <Drawer open={menuOpen} label={t('workspaceNavLabel')} onClose={() => setMenuOpen(false)}>
        <SideNavContent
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
                className="hidden shrink-0 rounded-xs sm:block lg:hidden"
              >
                <RepixMark className="h-8" decorative />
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
    icon: StarsMinimalisticIcon,
    to: '',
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
            <p className="text-sm text-muted-foreground tabular-nums">
              {t('onboardingProgress')
                .replace('{done}', String(status.doneCount))
                .replace('{total}', String(status.availableCount))}
            </p>
          ) : null}
        </CardHeader>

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
          <ol className="repix-enter-list mt-4 divide-y divide-border/70">
            {status.steps.map((step) => {
              const meta = STEP_META[step.key];
              const Icon = step.status === 'done' ? CheckCircleIcon : meta.icon;
              return (
                <li key={step.key} className="flex items-center gap-3.5 py-4 first:pt-1 last:pb-1">
                  <span
                    className={cn(
                      'inline-flex size-10 shrink-0 items-center justify-center rounded-sm',
                      step.status === 'done' && 'bg-success/15 text-foreground',
                      step.status === 'todo' && 'bg-secondary text-primary',
                      step.status === 'coming_soon' && 'bg-muted text-muted-foreground',
                    )}
                  >
                    <Icon aria-hidden="true" className="size-5" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{t(meta.titleKey)}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{t(meta.descKey)}</p>
                  </div>

                  {step.status === 'todo' && canEdit ? (
                    <Link
                      to={meta.to}
                      aria-label={t(meta.titleKey)}
                      onClick={() => haptic('tap')}
                      className="repix-press inline-flex size-10 shrink-0 items-center justify-center rounded-sm text-primary transition-colors duration-(--duration-base) hover:bg-secondary"
                    >
                      <ArrowRightIcon
                        aria-hidden="true"
                        className="repix-icon-nudge size-5 rtl:-scale-x-100"
                      />
                    </Link>
                  ) : (
                    <span className="shrink-0 text-xs font-medium text-muted-foreground">
                      {step.status === 'done' ? t('setupDoneLabel') : null}
                      {step.status === 'coming_soon' ? t('setupLaterLabel') : null}
                      {step.status === 'todo' ? t('onboardingNotStarted') : null}
                    </span>
                  )}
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
