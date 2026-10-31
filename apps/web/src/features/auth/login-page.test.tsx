import { AuthErrorCode } from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { ApiClientError } from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { authApi } from './auth-api';
import { AuthProvider } from './auth-provider';

describe('LoginPage & Sign Out Flow (US2)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('shows non-enumerating invalid credentials alert and rate-limit alert', async () => {
    const user = userEvent.setup();
    const loginSpy = vi
      .spyOn(authApi, 'login')
      .mockRejectedValueOnce(
        new ApiClientError(401, {
          code: AuthErrorCode.InvalidCredentials,
          message: 'Invalid email or password.',
        }),
      )
      .mockRejectedValueOnce(
        new ApiClientError(429, {
          code: AuthErrorCode.RateLimited,
          message: 'Too many requests.',
        }),
      );

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider skipInitialFetch>
          <MemoryRouter initialEntries={['/login']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await user.type(screen.getByLabelText(/email address/i), 'nobody@clinic.com');
    await user.type(screen.getByLabelText(/password/i), 'wrong-password');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password.');
    });

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/too many attempts/i);
    });
    expect(loginSpy).toHaveBeenCalledTimes(2);
  });

  it('signs in to /app and revokes session on Sign Out, returning to /login', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'login').mockResolvedValue({
      user: {
        id: 'u-1',
        email: 'karim@clinic.com',
        fullName: 'Karim Adel',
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
    });
    const logoutSpy = vi.spyOn(authApi, 'logout').mockResolvedValue(undefined);

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider skipInitialFetch>
          <MemoryRouter initialEntries={['/login']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await user.type(screen.getByLabelText(/email address/i), 'karim@clinic.com');
    await user.type(screen.getByLabelText(/password/i), 'correct-horse-battery');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to repix/i })).toBeInTheDocument();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });
});
