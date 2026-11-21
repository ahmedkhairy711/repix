import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { businessApi } from '@/features/business/business-api';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { WorkspaceAnalyticsGrid } from './workspace-analytics-grid';

describe('WorkspaceAnalyticsGrid (025-workspace-analytics-overview)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders live workspace KPI metrics and switches between 7d and 30d windows', async () => {
    const spy = vi
      .spyOn(businessApi, 'getOverviewAnalytics')
      .mockResolvedValueOnce({
        windowDays: 7,
        conversations: {
          openCount: 5,
          pendingCount: 2,
          closedCount: 11,
          unreadConversationsCount: 3,
          inboundMessagesWindow: 40,
          aiRepliesWindow: 24,
          agentRepliesWindow: 6,
          aiPausedCount: 1,
        },
        leads: { totalCount: 18, newInWindowCount: 4, qualifiedCount: 7, wonCount: 3 },
        channels: { connectedCount: 2, whatsappCount: 1, messengerCount: 1, errorCount: 0 },
        knowledge: { approvedCount: 12, draftCount: 2 },
        copilot: {
          connectedSystemsCount: 1,
          enabledActionsCount: 9,
          executionsWindow: 15,
          completedExecutionsWindow: 14,
          pendingApprovalsCount: 2,
        },
      })
      .mockResolvedValueOnce({
        windowDays: 30,
        conversations: {
          openCount: 5,
          pendingCount: 2,
          closedCount: 11,
          unreadConversationsCount: 3,
          inboundMessagesWindow: 120,
          aiRepliesWindow: 90,
          agentRepliesWindow: 10,
          aiPausedCount: 1,
        },
        leads: { totalCount: 18, newInWindowCount: 12, qualifiedCount: 7, wonCount: 3 },
        channels: { connectedCount: 2, whatsappCount: 1, messengerCount: 1, errorCount: 0 },
        knowledge: { approvedCount: 12, draftCount: 2 },
        copilot: {
          connectedSystemsCount: 1,
          enabledActionsCount: 9,
          executionsWindow: 48,
          completedExecutionsWindow: 46,
          pendingApprovalsCount: 2,
        },
      });

    render(
      <MemoryRouter>
        <LocaleProvider initialLocale="en">
          <WorkspaceAnalyticsGrid workspaceId="ws-1" />
        </LocaleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('3 unread')).toBeInTheDocument();
    expect(screen.getByText('80% handled by AI')).toBeInTheDocument();
    expect(screen.getByText('2 pending approvals')).toBeInTheDocument();
    expect(screen.getByText(/1 WhatsApp · 1 Messenger/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Last 30 days' }));
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith('ws-1', 30, expect.any(AbortSignal));
    });
    expect(await screen.findByText('90% handled by AI')).toBeInTheDocument();
  });
});
