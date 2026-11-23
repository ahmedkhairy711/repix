import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiStepProgressStack } from './ai-step-progress-stack';
import { MotionGrid } from './motion-grid';
import { ThinkingOrb } from './thinking-orb';

describe('AI interactive feedback primitives (MotionGrid, ThinkingOrb, AiStepProgressStack)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders 25 dot-matrix cells in MotionGrid and advances frames', () => {
    vi.useFakeTimers();
    const { container } = render(<MotionGrid state="searching" intervalMs={100} />);
    const grid = container.querySelector('[data-state="searching"]');
    expect(grid).toBeTruthy();
    expect(grid?.children.length).toBe(25);

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(grid?.children.length).toBe(25);
  });

  it('renders ThinkingOrb in both inline (20px) and avatar (64px) scales across states', () => {
    const { container, rerender } = render(<ThinkingOrb state="searching" size={20} />);
    expect(container.querySelector('[data-orb-state="searching"]')).toHaveAttribute(
      'data-orb-size',
      '20',
    );

    rerender(<ThinkingOrb state="solving" size={64} dark />);
    expect(container.querySelector('[data-orb-state="solving"]')).toHaveAttribute(
      'data-orb-size',
      '64',
    );
  });

  it('transitions AiStepProgressStack from step 1 to step 2 with live elapsed seconds', () => {
    vi.useFakeTimers();
    render(<AiStepProgressStack locale="ar" />);

    expect(screen.getByText('مساعد Repix يفكّر')).toBeInTheDocument();
    expect(screen.getByText('فهم طلبك')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(800);
    });

    expect(screen.getByText('تم')).toBeInTheDocument();
    expect(screen.getByText('تحديد التغييرات والبحث في البيانات')).toBeInTheDocument();
  });
});
