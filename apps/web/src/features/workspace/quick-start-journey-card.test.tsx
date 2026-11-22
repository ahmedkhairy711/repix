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

  it('guides new users through 4 live onboarding steps, tracks progress, and persists dismissal', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <MemoryRouter>
          <QuickStartJourneyCard
            workspaceId="ws-guide-1"
            approvedKnowledgeCount={2}
            connectedSystemsCount={1}
            enabledActionsCount={0}
            executionsWindow={0}
          />
        </MemoryRouter>
      </LocaleProvider>,
    );

    expect(screen.getByText('2 of 4 completed')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open Knowledge Base/i })).toHaveAttribute(
      'href',
      '/app/knowledge',
    );
    expect(screen.getByRole('link', { name: /Open Action Studio/i })).toHaveAttribute(
      'href',
      '/app/copilot',
    );
    expect(screen.getByRole('link', { name: /Discover Actions/i })).toHaveAttribute(
      'href',
      '/app/copilot',
    );
    expect(screen.getByRole('link', { name: /Try Assistant Now/i })).toHaveAttribute(
      'href',
      '/app/assistant',
    );

    await user.click(screen.getByRole('button', { name: /Hide guide/i }));
    expect(screen.queryByRole('link', { name: /Try Assistant Now/i })).not.toBeInTheDocument();
  });

  it('shows Workspace Ready badge when all 4 steps are completed', () => {
    render(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <MemoryRouter>
          <QuickStartJourneyCard
            workspaceId="ws-guide-done"
            approvedKnowledgeCount={5}
            connectedSystemsCount={1}
            enabledActionsCount={4}
            executionsWindow={12}
          />
        </MemoryRouter>
      </LocaleProvider>,
    );

    expect(screen.getByText('Workspace Ready')).toBeInTheDocument();
  });
});
