import type { ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { RepixMark } from '@/components/brand/repix-logo';
import { LoginPage } from '@/features/auth/login-page';
import { useAuth } from '@/features/auth/auth-provider';
import { BusinessProfilePage } from '@/features/business/business-profile-page';
import { ActionStudioPage } from '@/features/action-studio/action-studio-page';
import { AiSettingsPage } from '@/features/ai-settings/ai-settings-page';
import { AssistantPage } from '@/features/assistant/assistant-page';
import { ChannelsPage } from '@/features/channels/channels-page';
import { CopilotEmbedPage } from '@/features/copilot-embed/copilot-embed-page';
import { InboxPage } from '@/features/inbox/inbox-page';
import { KnowledgePage } from '@/features/knowledge/knowledge-page';
import { LeadsPage } from '@/features/leads/leads-page';
import { AcceptInvitationPage } from '@/features/team/accept-invitation-page';
import { TeamPage } from '@/features/team/team-page';
import { CreateWorkspacePage } from '@/features/workspace/create-workspace-page';
import { WorkspaceLayout, WorkspaceOverviewPage } from '@/features/workspace/workspace-shell-page';
import { useLocale } from '@/lib/i18n/locale-provider';

function SessionBootstrapScreen(): ReactElement {
  const { t } = useLocale();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6">
      <RepixMark className="h-14" animate="assemble" decorative />
      <output aria-live="polite" className="text-sm font-medium text-muted-foreground">
        {t('loadingSession')}
      </output>
    </main>
  );
}

export function GuestRoute(): ReactElement {
  const { status, session } = useAuth();
  if (status === 'loading') {
    return <SessionBootstrapScreen />;
  }
  if (status === 'authenticated') {
    return <Navigate to={session?.activeWorkspace ? '/app' : '/onboarding/workspace'} replace />;
  }
  return <Outlet />;
}

export function ProtectedRoute(): ReactElement {
  const { status } = useAuth();
  if (status === 'loading') {
    return <SessionBootstrapScreen />;
  }
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export function WorkspaceRequiredRoute(): ReactElement {
  const { status, session } = useAuth();
  if (status === 'loading') {
    return <SessionBootstrapScreen />;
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
    <Routes>
      <Route element={<GuestRoute />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>

      {/* Public / session-aware team invitation acceptance route */}
      <Route path="/invitations/accept" element={<AcceptInvitationPage />} />

      {/* Public isolated iframe route for the Embedded CRM Copilot Widget */}
      <Route path="/embed/copilot" element={<CopilotEmbedPage />} />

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
          <Route path="inbox" element={<InboxPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="team" element={<TeamPage />} />
          <Route path="assistant" element={<AssistantPage />} />
          <Route path="copilot" element={<ActionStudioPage />} />
          <Route path="settings/business" element={<BusinessProfilePage />} />
          <Route path="settings/channels" element={<ChannelsPage />} />
          <Route path="settings/ai" element={<AiSettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
