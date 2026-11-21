import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './button';

describe('Button', () => {
  it('updates pointer-origin liquid fill coordinates on hover and forwards click events', () => {
    const onClick = vi.fn<() => void>();
    render(
      <Button variant="outline" onClick={onClick}>
        Save changes
      </Button>,
    );

    const btn = screen.getByRole('button', { name: 'Save changes' });
    vi.spyOn(btn, 'getBoundingClientRect').mockReturnValue({
      left: 10,
      top: 20,
      width: 120,
      height: 40,
      right: 130,
      bottom: 60,
      x: 10,
      y: 20,
      toJSON: () => ({}),
    });

    fireEvent.pointerEnter(btn, { clientX: 50, clientY: 35, pointerType: 'mouse' });
    expect(btn.style.getPropertyValue('--btn-x')).toBe('40.0px');
    expect(btn.style.getPropertyValue('--btn-y')).toBe('15.0px');

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
