import { OAuthLoginErrorCode } from '@repix/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { authApi } from './auth-api';
import { AuthProvider } from './auth-provider';

describe('LoginPage & Google OAuth UX (US1 + US2)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('starts Google Sign-In with the active locale (English LTR and Arabic RTL)', async () => {
    const user = userEvent.setup();
    const startSpy = vi.spyOn(authApi, 'startGoogleSignIn').mockImplementation(() => {});

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <AuthProvider skipInitialFetch>
          <MemoryRouter initialEntries={['/login']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    const englishButton = screen.getByRole('button', { name: /continue with google/i });
    await user.click(englishButton);

    expect(startSpy).toHaveBeenCalledWith('en');
    expect(screen.getByRole('button', { name: /redirecting to google/i })).toBeDisabled();

    unmount();
    startSpy.mockClear();

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider skipInitialFetch>
          <MemoryRouter initialEntries={['/login']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'العربية' }));
    expect(document.documentElement.dir).toBe('rtl');

    await user.click(screen.getByRole('button', { name: /المتابعة باستخدام Google/i }));
    expect(startSpy).toHaveBeenCalledWith('ar');
  });

  it.each([
    {
      code: OAuthLoginErrorCode.Cancelled,
      role: 'status',
      expectedText: /google sign-in was cancelled/i,
    },
    {
      code: OAuthLoginErrorCode.UnverifiedEmail,
      role: 'alert',
      expectedText: /does not have a verified email address/i,
    },
    {
      code: OAuthLoginErrorCode.AccountDisabled,
      role: 'alert',
      expectedText: /this account has been disabled/i,
    },
    {
      code: OAuthLoginErrorCode.NotConfigured,
      role: 'alert',
      expectedText: /google sign-in is unavailable right now/i,
    },
    {
      code: OAuthLoginErrorCode.Failed,
      role: 'alert',
      expectedText: /could not verify your google sign-in session/i,
    },
  ])(
    'renders accessible feedback banner for /login?error=$code',
    ({ code, role, expectedText }) => {
      render(
        <LocaleProvider initialLocale="en">
          <AuthProvider skipInitialFetch>
            <MemoryRouter initialEntries={[`/login?error=${code}`]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>
        </LocaleProvider>,
      );

      expect(screen.getByRole(role)).toHaveTextContent(expectedText);
    },
  );

  it('renders Google profile avatar in /app and revokes session on Sign Out, returning to /login', async () => {
    const user = userEvent.setup();
    const logoutSpy = vi.spyOn(authApi, 'logout').mockResolvedValue(undefined);
    const avatarUrl = 'https://lh3.googleusercontent.com/a/karim-avatar';

    const { container } = render(
      <LocaleProvider initialLocale="en">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-1',
              email: 'karim@clinic.com',
              fullName: 'Karim Adel',
              avatarUrl,
              preferredLanguage: 'en',
            },
            activeWorkspace: {
              id: 'ws-1',
              name: 'Karim Dental',
              slug: 'karim-dental',
              defaultLanguage: 'en',
              timezone: 'Africa/Cairo',
              role: 'owner',
            },
            workspaces: [
              {
                id: 'ws-1',
                name: 'Karim Dental',
                slug: 'karim-dental',
                defaultLanguage: 'en',
                timezone: 'Africa/Cairo',
                role: 'owner',
              },
            ],
          }}
        >
          <MemoryRouter initialEntries={['/app']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    expect(container.querySelector(`img[src="${avatarUrl}"]`)).not.toBeNull();

    await user.click(screen.getByRole('button', { name: /sign out/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^sign out$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to repix/i })).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});
