import { Suspense, lazy, useEffect, useState, type ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { RepixMark } from '@/components/brand/repix-logo';
import { FlipFadeText } from '@/components/ui/flip-fade-text';
import { useAuth } from '@/features/auth/auth-provider';
import { LoginPage } from '@/features/auth/login-page';
import { CreateWorkspacePage } from '@/features/workspace/create-workspace-page';
import { WorkspaceLayout, WorkspaceOverviewPage } from '@/features/workspace/workspace-shell-page';
import { MESSAGING_CHANNELS_ENABLED } from '@/lib/feature-flags';
import { useLocale } from '@/lib/i18n/locale-provider';

const AcceptInvitationPage = lazy(() =>
  import('@/features/team/accept-invitation-page').then((m) => ({
    default: m.AcceptInvitationPage,
  })),
);
const CopilotEmbedPage = lazy(() =>
  import('@/features/copilot-embed/copilot-embed-page').then((m) => ({
    default: m.CopilotEmbedPage,
  })),
);
const InboxPage = lazy(() =>
  import('@/features/inbox/inbox-page').then((m) => ({ default: m.InboxPage })),
);
const LeadsPage = lazy(() =>
  import('@/features/leads/leads-page').then((m) => ({ default: m.LeadsPage })),
);
const KnowledgePage = lazy(() =>
  import('@/features/knowledge/knowledge-page').then((m) => ({ default: m.KnowledgePage })),
);
const TeamPage = lazy(() =>
  import('@/features/team/team-page').then((m) => ({ default: m.TeamPage })),
);
const AssistantPage = lazy(() =>
  import('@/features/assistant/assistant-page').then((m) => ({ default: m.AssistantPage })),
);
const ActionStudioPage = lazy(() =>
  import('@/features/action-studio/action-studio-page').then((m) => ({
    default: m.ActionStudioPage,
  })),
);
const BusinessProfilePage = lazy(() =>
  import('@/features/business/business-profile-page').then((m) => ({
    default: m.BusinessProfilePage,
  })),
);
const ChannelsPage = lazy(() =>
  import('@/features/channels/channels-page').then((m) => ({ default: m.ChannelsPage })),
);
const AiSettingsPage = lazy(() =>
  import('@/features/ai-settings/ai-settings-page').then((m) => ({ default: m.AiSettingsPage })),
);
const PlatformAdminPage = lazy(() =>
  import('@/features/platform-admin/platform-admin-page').then((m) => ({
    default: m.PlatformAdminPage,
  })),
);
const PrivacyPolicyPage = lazy(() =>
  import('@/features/legal/privacy-policy-page').then((m) => ({ default: m.PrivacyPolicyPage })),
);
const TermsOfServicePage = lazy(() =>
  import('@/features/legal/terms-of-service-page').then((m) => ({
    default: m.TermsOfServicePage,
  })),
);

function SessionBootstrapScreen(): ReactElement {
  const { t } = useLocale();
  const [slowWake, setSlowWake] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSlowWake(true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <RepixMark className="h-14" animate="assemble" decorative />
      <output aria-live="polite" className="text-sm font-medium text-muted-foreground">
        <FlipFadeText
          words={[
            t('loadingSession'),
            t('motionBootWord1'),
            t('motionBootWord2'),
            t('motionBootWord3'),
          ]}
          intervalMs={2000}
          textClassName="justify-center text-sm font-semibold tracking-wide text-muted-foreground"
        />
      </output>
      {slowWake ? (
        <p className="max-w-xs text-xs text-muted-foreground/80">{t('loadingServerWakeHint')}</p>
      ) : null}
    </main>
  );
}

export function GuestRoute(): ReactElement | null {
  const { status, session } = useAuth();
  if (status === 'loading') {
    return null;
  }
  if (status === 'authenticated') {
    return <Navigate to={session?.activeWorkspace ? '/app' : '/onboarding/workspace'} replace />;
  }
  return <Outlet />;
}

export function ProtectedRoute(): ReactElement | null {
  const { status } = useAuth();
  if (status === 'loading') {
    return null;
  }
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export function WorkspaceRequiredRoute(): ReactElement | null {
  const { status, session } = useAuth();
  if (status === 'loading') {
    return null;
  }
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace />;
  }
  if (!session?.activeWorkspace) {
    return <Navigate to="/onboarding/workspace" replace />;
  }
  return <Outlet />;
}

export function AppRoutes(): ReactElement {
  return (
    <Suspense fallback={<SessionBootstrapScreen />}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
        </Route>

        {/* Public / session-aware team invitation acceptance route */}
        <Route path="/invitations/accept" element={<AcceptInvitationPage />} />

        {/* Public isolated iframe route for the Embedded CRM Copilot Widget */}
        <Route path="/embed/copilot" element={<CopilotEmbedPage />} />

        {/* Public legal documents required for Google OAuth & Meta App Review */}
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsOfServicePage />} />

        {/* Legacy password auth routes redirect cleanly to Google Sign-In */}
        <Route path="/register" element={<Navigate to="/login" replace />} />
        <Route path="/forgot-password" element={<Navigate to="/login" replace />} />
        <Route path="/reset-password" element={<Navigate to="/login" replace />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/onboarding/workspace" element={<CreateWorkspacePage />} />
        </Route>

        <Route element={<WorkspaceRequiredRoute />}>
          <Route path="/app" element={<WorkspaceLayout />}>
            <Route index element={<WorkspaceOverviewPage />} />
            <Route
              path="inbox"
              element={
                MESSAGING_CHANNELS_ENABLED ? (
                  <InboxPage />
                ) : (
                  <Navigate to="/app/assistant" replace />
                )
              }
            />
            <Route
              path="leads"
              element={
                MESSAGING_CHANNELS_ENABLED ? (
                  <LeadsPage />
                ) : (
                  <Navigate to="/app/assistant" replace />
                )
              }
            />
            <Route path="knowledge" element={<KnowledgePage />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="assistant" element={<AssistantPage />} />
            <Route path="copilot" element={<ActionStudioPage />} />
            <Route
              path="settings/business"
              element={
                MESSAGING_CHANNELS_ENABLED ? (
                  <BusinessProfilePage />
                ) : (
                  <Navigate to="/app/knowledge" replace />
                )
              }
            />
            <Route
              path="settings/channels"
              element={
                MESSAGING_CHANNELS_ENABLED ? (
                  <ChannelsPage />
                ) : (
                  <Navigate to="/app/assistant" replace />
                )
              }
            />
            <Route path="settings/ai" element={<AiSettingsPage />} />
            <Route path="platform-admin" element={<PlatformAdminPage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/app" replace />} />
      </Routes>
    </Suspense>
  );
}
