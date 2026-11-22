import { PlanTier, WorkspaceAccessState } from '@repix/contracts';
import { useEffect, useState, type ReactElement } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import { RepixMark } from '@/components/brand/repix-logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { CloseCircleIcon, GlobalIcon, HamburgerMenuIcon, Logout2Icon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/spinner';
import { ThemeToggleButton } from '@/components/ui/theme-toggle';
import { useAuth } from '@/features/auth/auth-provider';
import {
  useUnreadAttention,
  useUnreadConversations,
} from '@/features/inbox/use-unread-conversations';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';
import { WORKSPACE_ROLE_LABEL_KEYS, WorkspaceSideNav } from './workspace-side-nav';
import { WorkspaceSwitcher } from './workspace-switcher';
import { WorkspaceSuspendedScreen, WorkspaceTrialBanner } from './workspace-trial-banner';

export { WorkspaceOverviewPage } from './workspace-overview-page';

const DESKTOP_NAV_QUERY = '(min-width: 64rem)';

export function WorkspaceLayout(): ReactElement | null {
  const { session, logout, switchWorkspace } = useAuth();
  const { toggleLocale, t } = useLocale();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const unreadCount = useUnreadConversations(
    MESSAGING_CHANNELS_ENABLED ? (session?.activeWorkspace?.id ?? '') : '',
  );
  useUnreadAttention(unreadCount, t('notifyNewMessageTitle'), t('notifyNewMessageBody'));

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
      setSignOutDialogOpen(false);
      await navigate('/login');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-dvh w-full gap-3 bg-background p-3 text-foreground lg:gap-4">
      <aside className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-60 shrink-0 rounded-xl bg-sidebar text-sidebar-foreground lg:block">
        <WorkspaceSideNav
          unreadCount={unreadCount}
          roleLabel={t(WORKSPACE_ROLE_LABEL_KEYS[activeWorkspace.role])}
          workspaceName={activeWorkspace.name}
          fullName={session.user.fullName}
          email={session.user.email}
          avatarUrl={session.user.avatarUrl}
          isPlatformAdmin={Boolean(session.isPlatformAdmin)}
        />
      </aside>

      <Drawer open={menuOpen} label={t('workspaceNavLabel')} onClose={() => setMenuOpen(false)}>
        <WorkspaceSideNav
          unreadCount={unreadCount}
          roleLabel={t(WORKSPACE_ROLE_LABEL_KEYS[activeWorkspace.role])}
          workspaceName={activeWorkspace.name}
          fullName={session.user.fullName}
          email={session.user.email}
          avatarUrl={session.user.avatarUrl}
          isPlatformAdmin={Boolean(session.isPlatformAdmin)}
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
                  setMenuOpen(false);
                  setSignOutDialogOpen(true);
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
              {activeWorkspace.planTier === PlanTier.Trial &&
              activeWorkspace.daysRemaining !== null &&
              activeWorkspace.daysRemaining !== undefined &&
              activeWorkspace.daysRemaining > 0 ? (
                <Badge
                  variant={
                    activeWorkspace.accessState === WorkspaceAccessState.TrialExpiring
                      ? 'warning'
                      : 'outline'
                  }
                >
                  {t('trialBadgeDaysLeft').replace('{days}', String(activeWorkspace.daysRemaining))}
                </Badge>
              ) : null}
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
                  setMenuOpen(false);
                  setSignOutDialogOpen(true);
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

        <main
          key={pathname}
          className="repix-page-transition w-full max-w-6xl flex-1 space-y-4 pb-4"
        >
          <WorkspaceTrialBanner workspace={activeWorkspace} />
          {activeWorkspace.accessState === WorkspaceAccessState.Suspended &&
          pathname !== '/app/platform-admin' ? (
            <WorkspaceSuspendedScreen workspace={activeWorkspace} />
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      <ConfirmDialog
        open={signOutDialogOpen}
        from="top"
        title={t('signOutConfirmTitle')}
        description={t('signOutConfirmDescription')}
        confirmLabel={signingOut ? t('signingOut') : t('signOutButton')}
        cancelLabel={t('signOutCancelButton')}
        closeLabel={t('dialogCloseLabel')}
        icon={<Logout2Icon aria-hidden="true" className="size-5 rtl:-scale-x-100" />}
        busy={signingOut}
        onCancel={() => setSignOutDialogOpen(false)}
        onConfirm={() => {
          void handleSignOut();
        }}
      />
    </div>
  );
}

export const WorkspaceShellPage = WorkspaceLayout;
