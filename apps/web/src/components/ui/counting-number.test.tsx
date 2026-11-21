import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CountingNumber } from './counting-number';

describe('CountingNumber', () => {
  it('renders 0 immediately when value is 0', () => {
    render(<CountingNumber value={0} />);
    expect(screen.getByText('0')).toBeInTheDocument();
  });
});
