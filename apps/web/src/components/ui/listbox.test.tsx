import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Listbox } from './listbox';

const OPTIONS = [
  { value: 'agent', label: 'Agent' },
  { value: 'admin', label: 'Admin' },
  { value: 'owner', label: 'Owner' },
];

function Harness({ onChange }: { onChange: (value: string) => void }): ReactElement {
  const [value, setValue] = useState('agent');
  return (
    <Listbox
      aria-label="Role"
      value={value}
      options={OPTIONS}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
    />
  );
}

describe('Listbox', () => {
  it('selects an option with the pointer and closes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: string) => void>();
    render(<Harness onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    await user.click(screen.getByRole('option', { name: 'Admin' }));

    expect(onChange).toHaveBeenCalledWith('admin');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Role' })).toHaveTextContent('Admin');
  });

  it('supports arrows, End, Home, typeahead, Enter, and Escape', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: string) => void>();
    render(<Harness onChange={onChange} />);
    const trigger = screen.getByRole('combobox', { name: 'Role' });

    trigger.focus();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{End}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('owner');
    expect(trigger).toHaveFocus();

    await user.keyboard('{ArrowDown}{Home}{ArrowDown}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('admin');

    await user.keyboard('{ArrowDown}o{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('owner');

    onChange.mockClear();
    await user.keyboard('{ArrowDown}{ArrowUp}{Escape}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('closes on an outside click without changing the value', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(value: string) => void>();
    render(<Harness onChange={onChange} />);

    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    await user.click(document.body);

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not open when disabled', () => {
    render(
      <Listbox
        aria-label="Role"
        value="agent"
        options={OPTIONS}
        onChange={vi.fn<(value: string) => void>()}
        disabled
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Role' })).toBeDisabled();
  });
});
