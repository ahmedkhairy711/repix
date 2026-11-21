import { LanguageCode } from '@repix/contracts';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { AnimatedSplash } from './animated-splash';

describe('AnimatedSplash', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows breathing status overlay while loading and removes overlay after zoom-through exit when ready', () => {
    vi.useFakeTimers();

    const { rerender } = render(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <AnimatedSplash ready={false}>
          <div>Live App Content</div>
        </AnimatedSplash>
      </LocaleProvider>,
    );

    expect(screen.getByRole('status')).toHaveTextContent(/loading your workspace/i);

    rerender(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <AnimatedSplash ready>
          <div>Live App Content</div>
        </AnimatedSplash>
      </LocaleProvider>,
    );

    act(() => {
      vi.advanceTimersByTime(750);
    });

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByText('Live App Content')).toBeInTheDocument();
  });
});
