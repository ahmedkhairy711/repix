import { render, screen } from '@testing-library/react';
import { App } from './app';

describe('App', () => {
  it('renders the brand promise', () => {
    render(<App />);
    expect(
      screen.getByRole('heading', { name: /conversations into customers/i }),
    ).toBeInTheDocument();
  });

  it('lists the MVP channels', () => {
    render(<App />);
    const channels = screen.getByRole('list', { name: /supported channels/i });
    expect(channels).toHaveTextContent('WhatsApp');
    expect(channels).toHaveTextContent('Messenger');
  });
});
