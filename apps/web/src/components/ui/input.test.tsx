import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Input } from './input';
import { SearchInput } from './search-input';
import { Textarea } from './textarea';

describe('text field direction', () => {
  it('keeps the page direction for an empty auto field, so the placeholder sits on the reading side', () => {
    render(<Input aria-label="search" dir="auto" value="" onChange={() => undefined} />);
    expect(screen.getByLabelText('search')).not.toHaveAttribute('dir');
  });

  it('follows typed text once there is some', () => {
    render(<Textarea aria-label="note" dir="auto" value="مرحبا" onChange={() => undefined} />);
    expect(screen.getByLabelText('note')).toHaveAttribute('dir', 'auto');
  });

  it('aligns left-to-right content with Arabic labels', () => {
    render(<Input aria-label="phone" dir="ltr" />);
    const input = screen.getByLabelText('phone');
    expect(input).toHaveAttribute('dir', 'ltr');
    expect(input).toHaveClass('rtl:text-right');
  });

  it('renders SearchInput icon as a non-overlapping flex sibling', () => {
    render(<SearchInput aria-label="Search entries" placeholder="Search…" />);
    const input = screen.getByLabelText('Search entries');
    expect(input.parentElement).toHaveClass('flex');
    expect(input).not.toHaveClass('ps-9');
  });
});
