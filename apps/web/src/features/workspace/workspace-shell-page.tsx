import { ChannelProvider } from '@repix/contracts';
import {
  CheckCircle2,
  Globe,
  Home,
  Layers,
  LogOut,
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useNavigate } from 'react-router';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import type { MessageKey } from '@/lib/i18n/messages';
import { WorkspaceSwitcher } from './workspace-switcher';

const CHANNEL_LABELS: Record<ChannelProvider, string> = {
  [ChannelProvider.WhatsApp]: 'WhatsApp',
  [ChannelProvider.Messenger]: 'Messenger',
};

interface UpcomingNavItem {
  labelKey: MessageKey;
  icon: typeof MessageSquare;
}

const UPCOMING_NAV_ITEMS: UpcomingNavItem[] = [
  { labelKey: 'navConversations', icon: MessageSquare },
  { labelKey: 'navLeads', icon: Users },
  { labelKey: 'navKnowledge', icon: Sparkles },
  { labelKey: 'navChannels', icon: Layers },
  { labelKey: 'navSettings', icon: Settings },
];

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? 'R';
  const second = parts[1]?.[0] ?? '';
  return `${first}${second}`.toUpperCase();
}

export function WorkspaceShellPage(): ReactElement | null {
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
    <div className="flex min-h-dvh bg-background text-foreground">
      {/* Brand Identity Deep Navy Sidebar (Desktop) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-e border-night-700/60 bg-sidebar p-5 text-start text-sidebar-foreground lg:flex">
        <div>
          <div className="px-1 py-1.5">
            <RepixLogo variant="inverted" animate="entrance" className="h-8" />
          </div>

          <nav aria-label={t('workspaceNavLabel')} className="mt-8 space-y-1.5">
            <div
              aria-current="page"
              className="flex items-center gap-3 rounded-sm bg-primary px-3.5 py-2.5 text-sm font-medium text-primary-foreground shadow-xs"
            >
              <Home aria-hidden="true" className="size-4 shrink-0" />
              <span>{t('navOverview')}</span>
            </div>

            {UPCOMING_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.labelKey}
                  aria-disabled="true"
                  className="flex items-center justify-between gap-2 rounded-sm px-3.5 py-2.5 text-sm text-slate-300/80"
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                  </span>
                  <span className="rounded-pill bg-night-700/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                    {t('comingSoonBadge')}
                  </span>
                </div>
              );
            })}
          </nav>
        </div>

        <div className="rounded-md border border-night-700/80 bg-night-900/70 p-3.5 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-medium text-white">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-purple-300" />
            <span>{t('tenantShieldCaption')}</span>
          </div>
          <p className="mt-1 truncate text-slate-300/80" dir="ltr">
            {activeWorkspace.slug}
          </p>
        </div>
      </aside>

      {/* Main Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-border bg-card">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="lg:hidden">
                <RepixLogo className="h-7" decorative />
              </div>
              <WorkspaceSwitcher
                activeWorkspace={activeWorkspace}
                workspaces={session.workspaces}
                onSwitchWorkspace={switchWorkspace}
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden items-center gap-2 rounded-pill border border-border bg-background py-1 ps-1.5 pe-3 sm:inline-flex">
                {session.user.avatarUrl ? (
                  <img
                    src={session.user.avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-6 rounded-pill object-cover"
                  />
                ) : (
                  <span className="inline-flex size-6 items-center justify-center rounded-pill bg-secondary text-xs font-semibold text-secondary-foreground">
                    {getInitials(session.user.fullName)}
                  </span>
                )}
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

        <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
          {/* Active Workspace Summary Card */}
          <section className="rounded-xl border border-border bg-card p-6 text-start shadow-sm sm:p-8">
            <div className="inline-flex items-center gap-2 rounded-pill bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
              <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
              <span>
                {t('activeWorkspaceLabel')}: {activeWorkspace.name}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold tracking-tight text-secondary-foreground">
              {t('workspaceReadyHeading')}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {t('workspaceReadyBody')}
            </p>

            <dl className="mt-6 grid grid-cols-1 gap-4 rounded-md border border-border bg-background p-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">{t('slugLabelPrefix')}</dt>
                <dd className="mt-1 font-medium text-foreground" dir="ltr">
                  {activeWorkspace.slug}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('timezoneLabelPrefix')}</dt>
                <dd className="mt-1 font-medium text-foreground" dir="ltr">
                  {activeWorkspace.timezone}
                </dd>
              </div>
            </dl>

            <ul className="mt-6 flex flex-wrap gap-2" aria-label="Supported channels">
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
          </section>

          {/* Operational Readiness Overview Cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-md border border-border bg-card p-5 text-start shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-secondary text-primary">
                  <MessageSquare aria-hidden="true" className="size-4" />
                </span>
                <span className="rounded-pill bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {t('statConversationsHint')}
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {t('statConversationsLabel')}
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-5 text-start shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-info/15 text-info">
                  <Users aria-hidden="true" className="size-4" />
                </span>
                <span className="rounded-pill bg-info/10 px-2.5 py-0.5 text-xs font-medium text-foreground">
                  {t('statLeadsHint')}
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {t('statLeadsLabel')}
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-5 text-start shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-secondary text-primary">
                  <Sparkles aria-hidden="true" className="size-4" />
                </span>
                <span className="rounded-pill bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                  {t('statKnowledgeHint')}
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {t('statKnowledgeLabel')}
              </p>
            </div>

            <div className="rounded-md border border-border bg-card p-5 text-start shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-sm bg-success/15 text-success">
                  <CheckCircle2 aria-hidden="true" className="size-4" />
                </span>
                <span className="rounded-pill bg-success/10 px-2.5 py-0.5 text-xs font-medium text-foreground">
                  {t('statHandoffsHint')}
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tabular-nums text-secondary-foreground">0</p>
              <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                {t('statHandoffsLabel')}
              </p>
            </div>
          </section>

          {/* 3-Step Setup Roadmap */}
          <section className="rounded-md border border-border bg-card p-6 text-start shadow-xs">
            <h2 className="text-base font-semibold text-secondary-foreground">
              {t('nextStepsHeading')}
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-sm border border-border bg-background p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-secondary-foreground">
                  <Layers aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span>{t('nextStepChannelTitle')}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t('nextStepChannelDesc')}
                </p>
              </div>

              <div className="rounded-sm border border-border bg-background p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-secondary-foreground">
                  <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span>{t('nextStepKnowledgeTitle')}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t('nextStepKnowledgeDesc')}
                </p>
              </div>

              <div className="rounded-sm border border-border bg-background p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-secondary-foreground">
                  <Users aria-hidden="true" className="size-4 shrink-0 text-primary" />
                  <span>{t('nextStepTeamTitle')}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {t('nextStepTeamDesc')}
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
