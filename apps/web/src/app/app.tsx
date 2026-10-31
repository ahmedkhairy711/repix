import { BrowserRouter } from 'react-router';
import { AuthProvider } from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { AppRoutes } from './router';

export function App() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </LocaleProvider>
  );
}
