import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FlipFadeText } from './flip-fade-text';

describe('FlipFadeText', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('cycles through English words and keeps Arabic/mixed phrases intact without splitting bidi order', () => {
    vi.useFakeTimers();

    const { rerender } = render(<FlipFadeText words={['READY', 'GROUNDED']} intervalMs={1000} />);
    expect(screen.getByText('R')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByText('G')).toBeInTheDocument();

    rerender(<FlipFadeText words={['قاعدة المعرفة المعتمدة']} intervalMs={1000} />);
    expect(screen.getByText('قاعدة المعرفة المعتمدة')).toBeInTheDocument();
  });
});
