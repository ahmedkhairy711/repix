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

function renderFlow(initialEntry: string, locale: 'ar' | 'en' = 'en') {
  return render(
    <LocaleProvider initialLocale={locale}>
      <AuthProvider skipInitialFetch>
        <MemoryRouter initialEntries={[initialEntry]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </LocaleProvider>,
  );
}

describe('ForgotPasswordPage & ResetPasswordPage (US4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders uniform non-enumerating confirmation state on forgot-password in Arabic RTL', async () => {
    const user = userEvent.setup();
    const forgotSpy = vi.spyOn(authApi, 'forgotPassword').mockResolvedValue({ accepted: true });

    renderFlow('/forgot-password', 'ar');
    expect(document.documentElement.dir).toBe('rtl');

    await user.type(screen.getByLabelText('البريد الإلكتروني'), 'mona@clinic.com');
    await user.click(screen.getByRole('button', { name: 'إرسال رابط الاستعادة' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'إذا كان هناك حساب مرتبط بهذا البريد الإلكتروني',
      );
    });
    expect(forgotSpy).toHaveBeenCalledWith({ email: 'mona@clinic.com' });
  });

  it('prompts for a new recovery link when reset token is missing or expired, and resets valid token', async () => {
    const user = userEvent.setup();

    const { unmount } = renderFlow('/reset-password');
    expect(screen.getByRole('alert')).toHaveTextContent(/missing or invalid/i);
    expect(screen.getByRole('link', { name: /request a new recovery link/i })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    unmount();

    const resetSpy = vi
      .spyOn(authApi, 'resetPassword')
      .mockRejectedValueOnce(
        new ApiClientError(400, {
          code: AuthErrorCode.ResetTokenInvalid,
          message: 'Expired token',
        }),
      )
      .mockResolvedValueOnce({ reset: true });

    const { unmount: unmountExpired } = renderFlow(
      '/reset-password?token=expired-token-value-1234',
    );
    await user.type(screen.getByLabelText(/^new password$/i), 'brand-new-pass-123');
    await user.type(screen.getByLabelText(/confirm new password/i), 'brand-new-pass-123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('link', { name: /request a new recovery link/i }),
      ).toBeInTheDocument();
    });
    unmountExpired();

    renderFlow('/reset-password?token=valid-reset-token-123456');
    await user.type(screen.getByLabelText(/^new password$/i), 'brand-new-pass-123');
    await user.type(screen.getByLabelText(/confirm new password/i), 'mismatch-pass');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/passwords do not match/i);

    await user.clear(screen.getByLabelText(/confirm new password/i));
    await user.type(screen.getByLabelText(/confirm new password/i), 'brand-new-pass-123');
    await user.click(screen.getByRole('button', { name: /update password/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to repix/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('status')).toHaveTextContent(/your password has been updated/i);
    expect(resetSpy).toHaveBeenCalledTimes(2);
  });
});
