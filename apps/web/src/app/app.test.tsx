import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authApi } from '@/features/auth/auth-api';
import { businessApi } from '@/features/business/business-api';
import { ApiClientError } from '@/lib/api-client';
import { App } from './app';

describe('App', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('redirects unauthenticated visitors to /login with the Repix brand promise', async () => {
    vi.spyOn(authApi, 'getSession').mockRejectedValue(
      new ApiClientError(401, {
        code: 'UNAUTHENTICATED',
        message: 'Authentication required.',
      }),
    );

    render(<App />);

    expect(screen.getByRole('status')).toHaveTextContent(/loading your workspace/i);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /sign in to repix/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();
    expect(screen.getByText(/conversations into customers/i)).toBeInTheDocument();
  });

  it('renders the workspace shell with only real, actionable content when authenticated', async () => {
    vi.spyOn(authApi, 'getSession').mockResolvedValue({
      user: {
        id: 'u-1',
        email: 'ahmed@noorclinic.com',
        fullName: 'Ahmed Khairy',
        preferredLanguage: 'en',
      },
      activeWorkspace: {
        id: 'ws-1',
        name: 'Noor Clinic',
        slug: 'noor-clinic',
        defaultLanguage: 'en',
        timezone: 'Africa/Cairo',
        role: 'owner',
      },
      workspaces: [
        {
          id: 'ws-1',
          name: 'Noor Clinic',
          slug: 'noor-clinic',
          defaultLanguage: 'en',
          timezone: 'Africa/Cairo',
          role: 'owner',
        },
      ],
    });

    vi.spyOn(businessApi, 'getOnboardingStatus').mockResolvedValue({
      steps: [
        { key: 'profile', status: 'todo' },
        { key: 'hours', status: 'todo' },
        { key: 'team', status: 'todo' },
        { key: 'channels', status: 'coming_soon' },
        { key: 'knowledge', status: 'coming_soon' },
      ],
      doneCount: 0,
      availableCount: 3,
      workingHours: null,
    });
    vi.spyOn(businessApi, 'getOverviewAnalytics').mockResolvedValue({
      windowDays: 7,
      conversations: {
        openCount: 0,
        pendingCount: 0,
        closedCount: 0,
        unreadConversationsCount: 0,
        inboundMessagesWindow: 0,
        aiRepliesWindow: 0,
        agentRepliesWindow: 0,
        aiPausedCount: 0,
      },
      leads: { totalCount: 0, newInWindowCount: 0, qualifiedCount: 0, wonCount: 0 },
      channels: { connectedCount: 0, whatsappCount: 0, messengerCount: 0, errorCount: 0 },
      knowledge: { approvedCount: 0, draftCount: 0 },
      copilot: {
        connectedSystemsCount: 0,
        enabledActionsCount: 0,
        executionsWindow: 0,
        completedExecutionsWindow: 0,
        pendingApprovalsCount: 0,
      },
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });

    expect(
      (await screen.findAllByRole('link', { name: /complete your business profile/i })).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('0 of 3 steps done')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /open menu/i })).toBeInTheDocument();
    for (const filler of [
      /grounded ai/i,
      /tenant-isolated/i,
      /pipeline ready/i,
      /captured leads/i,
    ]) {
      expect(screen.queryByText(filler)).not.toBeInTheDocument();
    }
  });

  it('skips /auth/me and full-app splash on /embed/copilot routes', async () => {
    window.history.pushState({}, '', '/embed/copilot?publicKey=pk_live_test&locale=en');
    const sessionSpy = vi.spyOn(authApi, 'getSession');

    render(<App />);

    expect(sessionSpy).not.toHaveBeenCalled();
    expect(await screen.findByPlaceholderText(/ask to perform a task/i)).toBeInTheDocument();
  });
});
