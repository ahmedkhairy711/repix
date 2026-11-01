import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { authApi } from '@/features/auth/auth-api';
import { AuthProvider } from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';

const WORKSPACE_ONE = {
  id: 'ws-1',
  name: 'Cairo Clinic',
  slug: 'cairo-clinic',
  defaultLanguage: 'ar' as const,
  timezone: 'Africa/Cairo',
  role: 'owner' as const,
};

const WORKSPACE_TWO = {
  id: 'ws-2',
  name: 'Alexandria Branch',
  slug: 'alex-branch',
  defaultLanguage: 'en' as const,
  timezone: 'Africa/Cairo',
  role: 'admin' as const,
};

describe('WorkspaceSwitcher (US3)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('supports keyboard navigation, switches active workspace, and adapts to Arabic RTL', async () => {
    const user = userEvent.setup();
    const switchSpy = vi.spyOn(authApi, 'switchWorkspace').mockResolvedValue({
      user: {
        id: 'u-1',
        email: 'owner@clinic.eg',
        fullName: 'Owner',
        preferredLanguage: 'ar',
      },
      activeWorkspace: WORKSPACE_TWO,
      workspaces: [WORKSPACE_ONE, WORKSPACE_TWO],
    });

    render(
      <LocaleProvider initialLocale="ar">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-1',
              email: 'owner@clinic.eg',
              fullName: 'Owner',
              preferredLanguage: 'ar',
            },
            activeWorkspace: WORKSPACE_ONE,
            workspaces: [WORKSPACE_ONE, WORKSPACE_TWO],
          }}
        >
          <MemoryRouter initialEntries={['/app']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    expect(document.documentElement.dir).toBe('rtl');

    const trigger = screen.getByRole('button', { name: /Cairo Clinic/i });
    await user.click(trigger);

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /مساحة عمل جديدة/i })).toBeInTheDocument();

    // Keyboard Escape closes the menu
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    // Reopen, arrow down to second workspace, and select it
    await user.click(trigger);
    await user.keyboard('{ArrowDown}{Enter}');

    await waitFor(() => {
      expect(switchSpy).toHaveBeenCalledWith('ws-2');
    });
    expect(screen.getByRole('button', { name: /Alexandria Branch/i })).toBeInTheDocument();
  });
});
