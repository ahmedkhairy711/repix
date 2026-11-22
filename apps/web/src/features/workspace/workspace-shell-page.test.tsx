import { LanguageCode, TenantRole } from '@repix/contracts';
import type { SessionStateDto } from '@repix/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as authProvider from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { WorkspaceLayout } from './workspace-shell-page';

function makeSession(): SessionStateDto {
  return {
    user: {
      id: 'user-1',
      email: 'ahmed@clinic.eg',
      fullName: 'Ahmed Khairy',
      preferredLanguage: LanguageCode.English,
    },
    activeWorkspace: {
      id: 'ws-1',
      name: 'Noor Clinic',
      slug: 'noor-clinic',
      defaultLanguage: LanguageCode.English,
      timezone: 'Africa/Cairo',
      role: TenantRole.Owner,
    },
    workspaces: [
      {
        id: 'ws-1',
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: LanguageCode.English,
        timezone: 'Africa/Cairo',
        role: TenantRole.Owner,
      },
    ],
  };
}

describe('WorkspaceLayout sign-out confirmation dialog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks for confirmation before signing out, cancels safely, and signs out only when confirmed', async () => {
    const user = userEvent.setup();
    const logoutSpy = vi.fn<authProvider.AuthContextValue['logout']>().mockResolvedValue(undefined);

    vi.spyOn(authProvider, 'useAuth').mockReturnValue({
      status: 'authenticated',
      session: makeSession(),
      startGoogleSignIn: vi.fn<authProvider.AuthContextValue['startGoogleSignIn']>(),
      logout: logoutSpy,
      createWorkspace: vi.fn<authProvider.AuthContextValue['createWorkspace']>(),
      switchWorkspace: vi.fn<authProvider.AuthContextValue['switchWorkspace']>(),
      applySession: vi.fn<authProvider.AuthContextValue['applySession']>(),
      refreshSession: vi
        .fn<authProvider.AuthContextValue['refreshSession']>()
        .mockResolvedValue(undefined),
    });

    render(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <MemoryRouter initialEntries={['/app']}>
          <Routes>
            <Route path="/app" element={<WorkspaceLayout />}>
              <Route index element={<div>Overview body</div>} />
            </Route>
            <Route path="/login" element={<div>Login screen</div>} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>,
    );

    const signOutButtons = screen.getAllByRole('button', { name: /sign out/i });
    const headerButton = signOutButtons[0];
    if (!headerButton) {
      throw new Error('Expected header sign-out button');
    }

    await user.click(headerButton);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: /sign out of repix/i })).toBeInTheDocument();
    expect(logoutSpy).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: /stay signed in/i }));
    expect(screen.queryByRole('heading', { name: /sign out of repix/i })).not.toBeInTheDocument();
    expect(logoutSpy).not.toHaveBeenCalled();

    await user.click(headerButton);
    const reopenedDialog = screen.getByRole('dialog');
    await user.click(within(reopenedDialog).getByRole('button', { name: /^sign out$/i }));

    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
  });
});
