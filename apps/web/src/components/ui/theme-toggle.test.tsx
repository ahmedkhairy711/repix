import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { ThemeProvider } from '@/lib/theme/theme-provider';
import { ThemeToggleButton } from './theme-toggle';

describe('ThemeToggleButton', () => {
  afterEach(() => {
    document.documentElement.classList.remove('dark');
    window.localStorage.clear();
  });

  it('toggles light and dark theme class on documentElement and persists preference', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initialTheme="light">
        <LocaleProvider initialLocale="en">
          <ThemeToggleButton />
        </LocaleProvider>
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(screen.getByRole('button', { name: /switch to dark mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('repix_theme')).toBe('dark');

    await user.click(screen.getByRole('button', { name: /switch to light mode/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
