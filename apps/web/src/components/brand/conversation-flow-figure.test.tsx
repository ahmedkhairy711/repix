import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConversationFlowFigure } from './conversation-flow-figure';

describe('ConversationFlowFigure', () => {
  it('is one described image', () => {
    render(<ConversationFlowFigure label="Messages become customers" />);
    expect(screen.getByTitle('Messages become customers')).toBeInTheDocument();
  });

  it('does not animate under reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const frame = vi.spyOn(window, 'requestAnimationFrame');

    render(<ConversationFlowFigure label="Messages become customers" />);

    expect(frame).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
