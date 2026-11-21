import type { ReactElement } from 'react';
import { BrowserRouter } from 'react-router';
import { AnimatedSplash } from '@/components/ui/animated-splash';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { AppRoutes } from './router';

function AppShellWithSplash(): ReactElement {
  const { status } = useAuth();
  return (
    <AnimatedSplash ready={status !== 'loading'}>
      <AppRoutes />
    </AnimatedSplash>
  );
}

export function App(): ReactElement {
  return (
    <ThemeProvider>
      <LocaleProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppShellWithSplash />
          </BrowserRouter>
        </AuthProvider>
      </LocaleProvider>
    </ThemeProvider>
  );
}
