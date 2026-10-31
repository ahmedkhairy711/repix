import { ChannelProvider } from '@repix/contracts';
import { Globe, LogOut, MessageSquare, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { RepixLogo } from '@/components/brand/repix-logo';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/auth-provider';
import { useLocale } from '@/lib/i18n/locale-provider';
import { WorkspaceSwitcher } from './workspace-switcher';

const CHANNEL_LABELS: Record<ChannelProvider, string> = {
  [ChannelProvider.WhatsApp]: 'WhatsApp',
  [ChannelProvider.Messenger]: 'Messenger',
};

export function WorkspaceShellPage() {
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
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <RepixLogo className="h-8" />
            <WorkspaceSwitcher
              activeWorkspace={activeWorkspace}
              workspaces={session.workspaces}
              onSwitchWorkspace={switchWorkspace}
            />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {session.user.fullName}
            </span>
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

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <section className="rounded-lg border border-border bg-card p-6 text-start shadow-sm sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-pill bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
            <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
            <span>
              {t('activeWorkspaceLabel')}: {activeWorkspace.name}
            </span>
          </div>

          <h1 className="mt-4 text-2xl font-semibold text-secondary-foreground">
            {t('workspaceReadyHeading')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t('workspaceReadyBody')}</p>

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
                className="inline-flex items-center gap-2 rounded-pill bg-accent px-3 py-1 text-sm text-accent-foreground"
              >
                <MessageSquare aria-hidden="true" className="size-4" />
                {CHANNEL_LABELS[channel]}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
