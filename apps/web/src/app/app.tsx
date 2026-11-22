import type { ReactElement } from 'react';
import { BrowserRouter } from 'react-router';
import { AnimatedSplash } from '@/components/ui/animated-splash';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { AppRoutes } from './router';

function isEmbeddedRoute(): boolean {
  return typeof window !== 'undefined' && window.location.pathname.startsWith('/embed/');
}

function AppShellWithSplash({ embedded }: { embedded: boolean }): ReactElement {
  const { status } = useAuth();
  if (embedded) {
    return <AppRoutes />;
  }
  return (
    <AnimatedSplash ready={status !== 'loading'}>
      <AppRoutes />
    </AnimatedSplash>
  );
}

export function App(): ReactElement {
  const embedded = isEmbeddedRoute();
  return (
    <ThemeProvider>
      <LocaleProvider>
        <AuthProvider skipInitialFetch={embedded}>
          <BrowserRouter>
            <AppShellWithSplash embedded={embedded} />
          </BrowserRouter>
        </AuthProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}
