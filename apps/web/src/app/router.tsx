import type { ReactElement } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router';
import { RepixLogo } from '@/components/brand/repix-logo';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';
import { LoginPage } from '@/features/auth/login-page';
import { RegisterPage } from '@/features/auth/register-page';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { useAuth } from '@/features/auth/auth-provider';
import { CreateWorkspacePage } from '@/features/workspace/create-workspace-page';
import { WorkspaceShellPage } from '@/features/workspace/workspace-shell-page';
import { useLocale } from '@/lib/i18n/locale-provider';

function SessionBootstrapScreen(): ReactElement {
  const { t } = useLocale();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6">
      <RepixLogo className="h-11" animate="pulse" />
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
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route path="/reset-password" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/onboarding/workspace" element={<CreateWorkspacePage />} />
      </Route>

      <Route element={<WorkspaceRequiredRoute />}>
        <Route path="/app" element={<WorkspaceShellPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/app" replace />} />
    </Routes>
  );
}
