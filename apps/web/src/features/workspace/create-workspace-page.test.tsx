import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { authApi } from '@/features/auth/auth-api';
import { AuthProvider } from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';

describe('CreateWorkspacePage & Retired Auth Route Redirects (US1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it.each(['/register', '/forgot-password', '/reset-password'])(
    'redirects retired password route %s cleanly to /login',
    (legacyPath) => {
      render(
        <LocaleProvider initialLocale="en">
          <AuthProvider skipInitialFetch>
            <MemoryRouter initialEntries={[legacyPath]}>
              <AppRoutes />
            </MemoryRouter>
          </AuthProvider>
        </LocaleProvider>,
      );

      expect(screen.getByRole('heading', { name: /sign in to repix/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
    },
  );

  it('redirects a newly signed-in Google user without a workspace to /onboarding/workspace and provisions an Owner workspace', async () => {
    const user = userEvent.setup();
    const createWorkspaceSpy = vi.spyOn(authApi, 'createWorkspace').mockResolvedValue({
      id: 'ws-new-1',
      name: 'Noor Clinic',
      slug: 'noor-clinic',
      defaultLanguage: 'en',
      timezone: 'Africa/Cairo',
      role: 'owner',
    });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-google-1',
              email: 'noor@clinic.eg',
              fullName: 'Noor Hassan',
              avatarUrl: 'https://lh3.googleusercontent.com/a/noor',
              preferredLanguage: 'en',
            },
            activeWorkspace: null,
            workspaces: [],
          }}
        >
          <MemoryRouter initialEntries={['/app']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    expect(
      screen.getByRole('heading', { name: /create a business workspace/i }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/business workspace name/i), 'Noor Clinic');
    await user.type(screen.getByLabelText(/workspace url identifier/i), 'Noor-Clinic');
    await user.click(screen.getByRole('button', { name: /create workspace/i }));

    await waitFor(() => {
      expect(createWorkspaceSpy).toHaveBeenCalledWith({
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: 'en',
        timezone: 'Africa/Cairo',
      });
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/active workspace: noor clinic/i)).toBeInTheDocument();
  });
});
