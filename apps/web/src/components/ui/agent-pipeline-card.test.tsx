import { LanguageCode } from '@repix/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { AgentPipelineCard } from './agent-pipeline-card';

describe('AgentPipelineCard', () => {
  it('renders Repix AI pipeline nodes and updates telemetry caption when a node is selected', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider initialLocale={LanguageCode.English}>
        <AgentPipelineCard />
      </LocaleProvider>,
    );

    expect(screen.getByText('Repix AI')).toBeInTheDocument();
    const knowledgeBtn = screen.getByRole('button', { name: /Knowledge/i });
    await user.click(knowledgeBtn);

    expect(screen.getByText(/Searching approved Knowledge Base/i)).toBeInTheDocument();
  });
});
