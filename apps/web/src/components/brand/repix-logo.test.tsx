import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RepixLogo, RepixMark } from './repix-logo';

describe('RepixLogo & RepixMark vector system', () => {
  it('renders independent animatable pixel nodes, R glyph, and wordmark with circular i-dot', () => {
    const { container } = render(<RepixLogo animate="entrance" />);

    expect(screen.getByTitle('Repix')).toBeInTheDocument();
    expect(container.querySelector('svg')).toHaveClass('repix-animate-entrance');
    expect(container.querySelector('.repix-pixel-1')).toBeInTheDocument();
    expect(container.querySelector('.repix-pixel-2')).toBeInTheDocument();
    expect(container.querySelector('.repix-pixel-3')).toBeInTheDocument();
    expect(container.querySelector('.repix-glyph-r')).toBeInTheDocument();
    expect(container.querySelector('.repix-wordmark')).toBeInTheDocument();
    expect(container.querySelector('.repix-wordmark-dot')).toBeInTheDocument();
  });

  it('supports decorative icon-only mark and assemble animation state without duplicate titles', () => {
    const { container } = render(<RepixMark decorative animate="assemble" variant="inverted" />);

    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('repix-animate-assemble');
    expect(container.querySelector('title')).not.toBeInTheDocument();
  });
});
