import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlipFadeText } from './flip-fade-text';

describe('FlipFadeText', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('cycles through English words over time and keeps Arabic words intact without splitting cursive letters', () => {
    vi.useFakeTimers();

    const { rerender } = render(<FlipFadeText words={['READY', 'GROUNDED']} intervalMs={1000} />);
    expect(screen.getByText('R')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('G')).toBeInTheDocument();

    // Arabic phrase must stay whole words (no single disconnected letters)
    rerender(<FlipFadeText words={['قاعدة المعرفة']} intervalMs={1000} />);
    expect(screen.getByText('قاعدة')).toBeInTheDocument();
    expect(screen.getByText('المعرفة')).toBeInTheDocument();
  });
});
