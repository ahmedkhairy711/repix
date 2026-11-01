import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Drawer } from './drawer';

describe('Drawer', () => {
  it('renders content only while open and locks page scroll', () => {
    const onClose = vi.fn<() => void>();
    const { rerender } = render(
      <Drawer open={false} label="Menu" onClose={onClose}>
        <p>Content</p>
      </Drawer>,
    );
    expect(screen.queryByText('Content')).not.toBeInTheDocument();

    rerender(
      <Drawer open label="Menu" onClose={onClose}>
        <p>Content</p>
      </Drawer>,
    );
    expect(screen.getByText('Content')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    rerender(
      <Drawer open={false} label="Menu" onClose={onClose}>
        <p>Content</p>
      </Drawer>,
    );
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on a backdrop click but not on a content click', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn<() => void>();
    const { container } = render(
      <Drawer open label="Menu" onClose={onClose}>
        <p>Content</p>
      </Drawer>,
    );

    await user.click(screen.getByText('Content'));
    expect(onClose).not.toHaveBeenCalled();

    const dialog = container.querySelector('dialog');
    if (!dialog) {
      throw new Error('dialog missing');
    }
    await user.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
