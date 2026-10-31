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

function renderAt(initialEntry: string) {
  return render(
    <LocaleProvider initialLocale="en">
      <AuthProvider skipInitialFetch>
        <MemoryRouter initialEntries={[initialEntry]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </LocaleProvider>,
  );
}

describe('RegisterPage & Workspace Onboarding (US1)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('switches between English (LTR) and Arabic (RTL) while preserving typed form values', async () => {
    const user = userEvent.setup();
    renderAt('/register');

    const fullNameInput = screen.getByLabelText(/full name/i);
    const workspaceInput = screen.getByLabelText(/business workspace name/i);

    await user.type(fullNameInput, 'Ahmed Khairy');
    await user.type(workspaceInput, 'Noor Clinic');

    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');

    await user.click(screen.getByRole('button', { name: 'العربية' }));

    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(screen.getByLabelText('الاسم الكامل')).toHaveValue('Ahmed Khairy');
    expect(screen.getByLabelText('اسم النشاط / مساحة العمل')).toHaveValue('Noor Clinic');
  });

  it('registers account + workspace with Owner role and navigates to /app', async () => {
    const user = userEvent.setup();
    const registerSpy = vi.spyOn(authApi, 'register').mockResolvedValue({
      user: {
        id: 'u-1',
        email: 'ahmed@noorclinic.com',
        fullName: 'Ahmed Khairy',
        preferredLanguage: 'en',
      },
      activeWorkspace: {
        id: 'ws-1',
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: 'en',
        timezone: 'Africa/Cairo',
        role: 'owner',
      },
      workspaces: [
        {
          id: 'ws-1',
          name: 'Noor Clinic',
          slug: 'noor-clinic',
          defaultLanguage: 'en',
          timezone: 'Africa/Cairo',
          role: 'owner',
        },
      ],
    });

    renderAt('/register');

    await user.type(screen.getByLabelText(/full name/i), 'Ahmed Khairy');
    await user.type(screen.getByLabelText(/email address/i), 'ahmed@noorclinic.com');
    await user.type(screen.getByLabelText(/^password$/i), 'correct-horse-battery');
    await user.type(screen.getByLabelText(/business workspace name/i), 'Noor Clinic');

    await user.click(screen.getByRole('button', { name: /create account & workspace/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });
    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: 'Ahmed Khairy',
        email: 'ahmed@noorclinic.com',
        workspace: expect.objectContaining({
          name: 'Noor Clinic',
          timezone: 'Africa/Cairo',
        }),
      }),
    );
  });

  it('displays server conflict error alert and redirects zero-workspace users to /onboarding/workspace', async () => {
    const user = userEvent.setup();
    vi.spyOn(authApi, 'register').mockRejectedValue(
      new ApiClientError(409, {
        code: AuthErrorCode.EmailAlreadyRegistered,
        message: 'An account with this email address already exists.',
      }),
    );

    const { unmount } = renderAt('/register');

    await user.type(screen.getByLabelText(/full name/i), 'Ahmed Khairy');
    await user.type(screen.getByLabelText(/email address/i), 'ahmed@noorclinic.com');
    await user.type(screen.getByLabelText(/^password$/i), 'correct-horse-battery');
    await user.type(screen.getByLabelText(/business workspace name/i), 'Noor Clinic');
    await user.click(screen.getByRole('button', { name: /create account & workspace/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/already exists/i);
    });

    unmount();

    // Authenticated user with zero workspaces visiting /app is guided to /onboarding/workspace
    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-2',
              email: 'sara@store.eg',
              fullName: 'Sara Hassan',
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
  });
});
