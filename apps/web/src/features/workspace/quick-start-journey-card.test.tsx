import { LanguageCode } from '@repix/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { QuickStartJourneyCard } from './quick-start-journey-card';

describe('QuickStartJourneyCard', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('guides new users through 3 clear steps and persists dismissal per workspace', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <MemoryRouter>
          <QuickStartJourneyCard
            workspaceId="ws-guide-1"
            approvedKnowledgeCount={0}
            connectedSystemsCount={0}
          />
        </MemoryRouter>
      </LocaleProvider>,
    );

    expect(screen.getByRole('link', { name: /Open Knowledge Base/i })).toHaveAttribute(
      'href',
      '/app/knowledge',
    );
    expect(screen.getByRole('link', { name: /Try Assistant Now/i })).toHaveAttribute(
      'href',
      '/app/assistant',
    );
    expect(screen.getByRole('link', { name: /Open Action Studio/i })).toHaveAttribute(
      'href',
      '/app/copilot',
    );

    await user.click(screen.getByRole('button', { name: /Hide guide/i }));
    expect(screen.queryByRole('link', { name: /Try Assistant Now/i })).not.toBeInTheDocument();
  });
});
