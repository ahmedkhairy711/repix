import { ChannelProvider } from '@repix/contracts';
import {
  ArrowRight,
  CheckCircle2,
  Globe,
  Home,
  Layers,
  LogOut,
  MessageSquare,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
} from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { RepixLogo } from '@/components/brand/repix-logo';
import { UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { WorkspaceSwitcher } from './workspace-switcher';

const CHANNEL_LABELS: Record<ChannelProvider, string> = {
  [ChannelProvider.WhatsApp]: 'WhatsApp',
  [ChannelProvider.Messenger]: 'Messenger',
};

interface ActiveNavItem {
  to: string;
  end?: boolean;
  labelKey: MessageKey;
  icon: typeof Home;
}

interface UpcomingNavItem {
  labelKey: MessageKey;
  icon: typeof MessageSquare;
}

const ACTIVE_NAV_ITEMS: ActiveNavItem[] = [
  { to: '/app', end: true, labelKey: 'navOverview', icon: Home },
  { to: '/app/team', labelKey: 'navTeam', icon: UserCog },
];

const UPCOMING_NAV_ITEMS: UpcomingNavItem[] = [
  { labelKey: 'navConversations', icon: MessageSquare },
  { labelKey: 'navLeads', icon: Users },
  { labelKey: 'navKnowledge', icon: Sparkles },
  { labelKey: 'navChannels', icon: Layers },
  { labelKey: 'navSettings', icon: Settings },
];

export function WorkspaceLayout(): ReactElement | null {
  const { session, logout, switchWorkspace } = useAuth();
  const { toggleLocale, t } = useLocale();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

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
    <div className="flex min-h-dvh w-full gap-3 bg-background p-2.5 text-foreground sm:gap-4 sm:p-3.5 lg:gap-5 lg:p-4">
      {/* Full-Height Floating Rounded Deep Navy Sidebar Island (Desktop) */}
      <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-64 shrink-0 flex-col justify-between rounded-2xl border border-night-700/60 bg-sidebar p-5 text-start text-sidebar-foreground shadow-xs lg:flex xl:w-72">
        <div>
          <div className="px-1.5 py-1">
            <RepixLogo variant="inverted" animate="entrance" className="h-8" />
          </div>

          <nav aria-label={t('workspaceNavLabel')} className="mt-8 space-y-1.5">
            {ACTIVE_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 rounded-md px-3.5 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-xs'
                        : 'text-slate-300 hover:bg-night-700/60 hover:text-white',
                    )
                  }
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" />
                  <span className="truncate">{t(item.labelKey)}</span>
                </NavLink>
              );
            })}

            <div className="my-3 border-t border-night-700/60" />

            {UPCOMING_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.labelKey}
                  aria-disabled="true"
                  className="flex items-center justify-between gap-2 rounded-md px-3.5 py-2 text-sm text-slate-300/75"
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </span>
                  <span className="rounded-pill bg-night-700/80 px-2 py-0.5 text-xs font-medium text-slate-300">
                    {t('comingSoonBadge')}
                  </span>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="rounded-xl border border-night-700/80 bg-night-900/75 p-3.5 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-medium text-white">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-purple-300" />
            <span>{t('tenantShieldCaption')}</span>
          </div>
          <p className="mt-1 truncate text-slate-300/80" dir="ltr">
            {activeWorkspace.slug}
          </p>
        </div>
      </aside>

      {/* Full-Width Main Workspace Bento Column */}
      <div className="flex min-w-0 flex-1 flex-col gap-4 lg:gap-5">
        {/* Floating Rounded Top Utility Island */}
        <header className="w-full rounded-xl border border-border/60 bg-card px-4 py-3 shadow-2xs sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="lg:hidden">
                <RepixLogo className="h-7" decorative />
              </div>
              <WorkspaceSwitcher
                activeWorkspace={activeWorkspace}
                workspaces={session.workspaces}
                onSwitchWorkspace={switchWorkspace}
              />

              {/* Mobile Segmented Navigation Pills */}
              <nav
                aria-label={t('workspaceNavLabel')}
                className="flex items-center gap-1 rounded-pill bg-background p-1 lg:hidden"
              >
                {ACTIVE_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'rounded-pill px-3 py-1 text-xs font-medium transition-colors',
                        isActive
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )
                    }
                  >
                    {t(item.labelKey)}
                  </NavLink>
                ))}
              </nav>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Clerivo-inspired Grounded AI Operational Status Capsule */}
              <div className="hidden items-center gap-2 rounded-pill bg-navy-950 py-1 ps-2 pe-3 text-xs text-white xl:inline-flex">
                <span className="inline-flex size-5 items-center justify-center rounded-pill bg-purple-500/30 text-purple-300">
                  <Sparkles aria-hidden="true" className="size-3" />
                </span>
                <span className="font-medium">{t('aiStatusCapsuleLabel')}</span>
                <span className="rounded-pill bg-success/20 px-2 py-0.5 text-xs font-semibold text-success">
                  {t('aiStatusCapsuleBadge')}
                </span>
              </div>

              <div className="hidden items-center gap-2 rounded-pill border border-border/70 bg-background/80 py-1 ps-1.5 pe-3 sm:inline-flex">
                <UserAvatar
                  fullName={session.user.fullName}
                  avatarUrl={session.user.avatarUrl}
                  size="sm"
                />
                <span className="max-w-36 truncate text-xs font-medium text-foreground">
                  {session.user.fullName}
                </span>
              </div>

              <ThemeToggleButton />

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleLocale}
                aria-label={t('switchLanguage')}
              >
                <Globe aria-hidden="true" className="size-4" />
                <span>{t('switchLanguage')}</span>
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={signingOut}
                onClick={() => {
                  void handleSignOut();
                }}
              >
                <LogOut aria-hidden="true" className="size-4" />
                <span>{signingOut ? t('signingOut') : t('signOutButton')}</span>
              </Button>
            </div>
          </div>
        </header>

        <main className="w-full flex-1 space-y-5 pb-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function WorkspaceOverviewPage(): ReactElement | null {
  const { session } = useAuth();
  const { t } = useLocale();

  const activeWorkspace = session?.activeWorkspace;
  if (!session || !activeWorkspace) {
    return null;
  }

  return (
    <>
      {/* Top Bento Row: Active Workspace Summary + EduWay-style Dual Highlight Cards */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Card className="xl:col-span-7 sm:p-7">
          <Badge variant="secondary">
            <ShieldCheck aria-hidden="true" className="size-3.5 text-primary" />
            <span>
              {t('activeWorkspaceLabel')}: {activeWorkspace.name}
            </span>
          </Badge>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-secondary-foreground">
            {t('workspaceReadyHeading')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t('workspaceReadyBody')}
          </p>

          <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-border/60 bg-background/80 p-3.5 text-sm">
              <dt className="text-xs text-muted-foreground">{t('slugLabelPrefix')}</dt>
              <dd className="mt-1 font-semibold text-foreground" dir="ltr">
                {activeWorkspace.slug}
              </dd>
            </div>
            <div className="rounded-md border border-border/60 bg-background/80 p-3.5 text-sm">
              <dt className="text-xs text-muted-foreground">{t('timezoneLabelPrefix')}</dt>
              <dd className="mt-1 font-semibold text-foreground" dir="ltr">
                {activeWorkspace.timezone}
              </dd>
            </div>
          </dl>

          <ul className="mt-5 flex flex-wrap gap-2" aria-label="Supported channels">
            {Object.values(ChannelProvider).map((channel) => (
              <li
                key={channel}
                className="inline-flex items-center gap-2 rounded-pill bg-accent px-3.5 py-1.5 text-xs font-medium text-accent-foreground"
              >
                <MessageSquare aria-hidden="true" className="size-3.5 text-primary" />
                <span>{CHANNEL_LABELS[channel]}</span>
              </li>
            ))}
          </ul>
        </Card>

        {/* EduWay & Financial-Dashboard Inspired Dual Highlight Bento Card */}
        <Card className="flex flex-col justify-between xl:col-span-5 sm:p-7">
          <CardHeader>
            <CardTitle>{t('teamPageTitle')}</CardTitle>
            <Link
              to="/app/team"
              aria-label={t('manageTeamCta')}
              className="inline-flex size-9 items-center justify-center rounded-pill border border-border bg-background text-secondary-foreground transition-colors hover:border-primary hover:text-primary"
            >
              <Plus aria-hidden="true" className="size-4" />
            </Link>
          </CardHeader>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-secondary p-4 text-secondary-foreground">
              <Sparkles aria-hidden="true" className="size-5 text-primary" />
              <p className="mt-3 text-sm font-semibold">{t('showcasePillarGrounded')}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('nextStepKnowledgeDesc')}
              </p>
            </div>

            <div className="rounded-lg bg-navy-950 p-4 text-white">
              <Users aria-hidden="true" className="size-5 text-purple-300" />
              <p className="mt-3 text-sm font-semibold">{t('navTeam')}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{t('nextStepTeamDesc')}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/60 pt-4">
            <div className="flex items-center gap-2">
              <UserAvatar
                fullName={session.user.fullName}
                avatarUrl={session.user.avatarUrl}
                size="sm"
              />
              <span className="truncate text-xs font-medium text-muted-foreground">
                {session.user.fullName}
              </span>
            </div>

            <Link
              to="/app/team"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <span>{t('manageTeamCta')}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
            </Link>
          </div>
        </Card>
      </div>

      {/* Operational Readiness Bento Stat Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex size-10 items-center justify-center rounded-sm bg-secondary text-primary">
              <MessageSquare aria-hidden="true" className="size-4" />
            </span>
            <Badge variant="outline">{t('statConversationsHint')}</Badge>
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">
            {t('statConversationsLabel')}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex size-10 items-center justify-center rounded-sm bg-info/15 text-info">
              <Users aria-hidden="true" className="size-4" />
            </span>
            <Badge variant="info">{t('statLeadsHint')}</Badge>
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">{t('statLeadsLabel')}</p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex size-10 items-center justify-center rounded-sm bg-secondary text-primary">
              <Sparkles aria-hidden="true" className="size-4" />
            </span>
            <Badge variant="secondary">{t('statKnowledgeHint')}</Badge>
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">
            {t('statKnowledgeLabel')}
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex size-10 items-center justify-center rounded-sm bg-success/15 text-success">
              <CheckCircle2 aria-hidden="true" className="size-4" />
            </span>
            <Badge variant="success">{t('statHandoffsHint')}</Badge>
          </div>
          <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">
            {t('statHandoffsLabel')}
          </p>
        </Card>
      </section>

      {/* 3-Step Setup Roadmap Bento Cards */}
      <Card>
        <CardTitle>{t('nextStepsHeading')}</CardTitle>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-lg border border-border/60 bg-background/75 p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-card text-primary shadow-2xs">
                  <Layers aria-hidden="true" className="size-4" />
                </span>
                <Badge variant="outline">{t('comingSoonBadge')}</Badge>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-secondary-foreground">
                {t('nextStepChannelTitle')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('nextStepChannelDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-border/60 bg-background/75 p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-card text-primary shadow-2xs">
                  <Sparkles aria-hidden="true" className="size-4" />
                </span>
                <Badge variant="outline">{t('comingSoonBadge')}</Badge>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-secondary-foreground">
                {t('nextStepKnowledgeTitle')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('nextStepKnowledgeDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-primary/25 bg-secondary/45 p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-card text-primary shadow-2xs">
                  <UserCog aria-hidden="true" className="size-4" />
                </span>
                <Badge variant="primary">{t('navTeam')}</Badge>
              </div>
              <h3 className="mt-3 text-sm font-semibold text-secondary-foreground">
                {t('nextStepTeamTitle')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {t('nextStepTeamDesc')}
              </p>
            </div>

            <Link
              to="/app/team"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <span>{t('manageTeamCta')}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
            </Link>
          </div>
        </div>
      </Card>
    </>
  );
}

export const WorkspaceShellPage = WorkspaceLayout;
