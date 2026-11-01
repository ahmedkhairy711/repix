import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './confirm-dialog';

function renderDialog(overrides: { open?: boolean; busy?: boolean } = {}) {
  const onConfirm = vi.fn<() => void>();
  const onCancel = vi.fn<() => void>();
  render(
    <ConfirmDialog
      open={overrides.open ?? true}
      busy={overrides.busy ?? false}
      title="Remove this teammate?"
      description="They lose access."
      confirmLabel="Remove"
      cancelLabel="Cancel"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />,
  );
  return { onConfirm, onCancel };
}

describe('ConfirmDialog', () => {
  it('renders nothing actionable while closed', () => {
    renderDialog({ open: false });
    expect(screen.queryByText('Remove this teammate?')).not.toBeInTheDocument();
  });

  it('reports confirm and cancel separately', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = renderDialog();

    await user.click(screen.getByText('Cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(screen.getByText('Remove'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('blocks both actions while busy', () => {
    renderDialog({ busy: true });
    expect(screen.getByText('Cancel').closest('button')).toBeDisabled();
    expect(screen.getByText('Remove').closest('button')).toBeDisabled();
  });
});
