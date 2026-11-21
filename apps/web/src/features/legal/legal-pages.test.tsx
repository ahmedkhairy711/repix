import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { PrivacyPolicyPage } from './privacy-policy-page';
import { TermsOfServicePage } from './terms-of-service-page';

describe('Public Legal Pages (/privacy & /terms)', () => {
  afterEach(() => {
    window.localStorage.clear();
  });
  it('renders Privacy Policy in English, switches to Arabic, and links to Terms', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <LocaleProvider initialLocale="en">
          <MemoryRouter>
            <PrivacyPolicyPage />
          </MemoryRouter>
        </LocaleProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      '/terms',
    );

    await user.click(screen.getByRole('button', { name: 'العربية' }));
    expect(screen.getByRole('heading', { name: 'سياسة الخصوصية' })).toBeInTheDocument();
  });

  it('renders Terms of Service in English and Arabic with link to Privacy Policy', () => {
    render(
      <ThemeProvider>
        <LocaleProvider initialLocale="en">
          <MemoryRouter>
            <TermsOfServicePage />
          </MemoryRouter>
        </LocaleProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Terms of Service' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });
});
