import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { ClockCircleIcon, ShopIcon } from './icons';
import { SegmentedTabs, type SegmentedTabOption } from './segmented-tabs';

const OPTIONS: SegmentedTabOption<'basics' | 'hours' | 'team'>[] = [
  { value: 'basics', label: 'Basics', icon: ShopIcon },
  { value: 'hours', label: 'Hours', icon: ClockCircleIcon, attention: true },
  { value: 'team', label: 'Team', count: 3 },
];

function Harness({ dir = 'ltr' }: { dir?: 'ltr' | 'rtl' }) {
  const [value, setValue] = useState<'basics' | 'hours' | 'team'>('basics');
  return (
    <div dir={dir}>
      <SegmentedTabs
        layout="scroll"
        label="Sections"
        value={value}
        options={OPTIONS}
        attentionLabel="needs attention"
        onChange={setValue}
      />
    </div>
  );
}

describe('SegmentedTabs', () => {
  it('names tabs with their count and attention marker', () => {
    render(<Harness />);
    expect(screen.getByRole('tab', { name: 'Team 3' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Hours needs attention' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Basics' })).toHaveAttribute('aria-selected', 'true');
  });

  it('selects on click and keeps a single tab stop', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('tab', { name: 'Team 3' }));
    expect(screen.getByRole('tab', { name: 'Team 3' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Basics' })).toHaveAttribute('tabindex', '-1');
  });

  it('moves with the arrow that points forward in the reading direction', async () => {
    const user = userEvent.setup();
    render(<Harness dir="rtl" />);
    screen.getByRole('tab', { name: 'Basics' }).focus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Hours needs attention' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Team 3' })).toHaveAttribute('aria-selected', 'true');
  });
});
