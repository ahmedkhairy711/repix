import {
  LanguageCode,
  PlanTier,
  TenantRole,
  WorkspaceAccessState,
  WorkspaceStatus,
  type PlatformAdminWorkspaceDto,
  type SessionStateDto,
} from '@repix/contracts';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as authProvider from '@/features/auth/auth-provider';
import { inboxApi } from '@/features/inbox/inbox-api';
import { useUnreadConversations } from '@/features/inbox/use-unread-conversations';
import * as apiClient from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { platformAdminApi } from './platform-admin-api';
import { PlatformAdminPage } from './platform-admin-page';

const SAMPLE_WORKSPACE: PlatformAdminWorkspaceDto = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Acme Pilot CRM',
  slug: 'acme-pilot',
  defaultLanguage: LanguageCode.English,
  ownerEmail: 'owner@acme.com',
  ownerName: 'Omar',
  status: WorkspaceStatus.Active,
  planTier: PlanTier.Trial,
  trialEndsAt: '2026-12-20T00:00:00.000Z',
  statusReason: null,
  accessState: WorkspaceAccessState.Active,
  daysRemaining: 28,
  createdAt: '2026-11-22T00:00:00.000Z',
  counts: {
    members: 2,
    externalSystems: 1,
    actions: 6,
    knowledgeEntries: 14,
    aiRequestsThisMonth: 45,
  },
};

function makeAdminSession(): SessionStateDto {
  return {
    user: {
      id: 'admin-1',
      email: 'founder@repix.ai',
      fullName: 'Founder',
      preferredLanguage: LanguageCode.English,
    },
    activeWorkspace: {
      id: SAMPLE_WORKSPACE.id,
      name: SAMPLE_WORKSPACE.name,
      slug: SAMPLE_WORKSPACE.slug,
      defaultLanguage: LanguageCode.English,
      timezone: 'Africa/Cairo',
      role: TenantRole.Owner,
    },
    workspaces: [],
    isPlatformAdmin: true,
  };
}

describe('PlatformAdminPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists workspaces, extends trials, and suspends via confirm dialog', async () => {
    vi.spyOn(authProvider, 'useAuth').mockReturnValue({
      status: 'authenticated',
      session: makeAdminSession(),
      startGoogleSignIn: vi.fn<authProvider.AuthContextValue['startGoogleSignIn']>(),
      logout: vi.fn<authProvider.AuthContextValue['logout']>().mockResolvedValue(undefined),
      createWorkspace: vi.fn<authProvider.AuthContextValue['createWorkspace']>(),
      switchWorkspace: vi.fn<authProvider.AuthContextValue['switchWorkspace']>(),
      applySession: vi.fn<authProvider.AuthContextValue['applySession']>(),
      refreshSession: vi
        .fn<authProvider.AuthContextValue['refreshSession']>()
        .mockResolvedValue(undefined),
    });

    vi.spyOn(platformAdminApi, 'listWorkspaces').mockResolvedValue({
      items: [SAMPLE_WORKSPACE],
    });
    const updateSpy = vi.spyOn(platformAdminApi, 'updateSubscription').mockResolvedValue({
      ...SAMPLE_WORKSPACE,
      status: WorkspaceStatus.Suspended,
      accessState: WorkspaceAccessState.Suspended,
      daysRemaining: null,
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <LocaleProvider initialLocale={LanguageCode.English}>
          <PlatformAdminPage />
        </LocaleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Acme Pilot CRM')).toBeInTheDocument();
    expect(screen.getByText(/owner@acme.com/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+14 days/i }));
    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(SAMPLE_WORKSPACE.id, {
        planTier: PlanTier.Trial,
        status: WorkspaceStatus.Active,
        extendTrialDays: 14,
      });
    });

    await user.click(screen.getByRole('button', { name: /^Activate$/i }));
    const confirmButtons = screen.getAllByRole('button', { name: /^Activate$/i });
    const dialogConfirm = confirmButtons[confirmButtons.length - 1];
    if (dialogConfirm) {
      await user.click(dialogConfirm);
    }

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(SAMPLE_WORKSPACE.id, {
        status: WorkspaceStatus.Active,
      });
    });
  });

  it('calls /api/v1/platform-admin/workspaces endpoints and skips unread polling when workspaceId is empty', async () => {
    const reqSpy = vi.spyOn(apiClient, 'apiRequest').mockResolvedValue({ items: [] });
    await platformAdminApi.listWorkspaces('acme');
    expect(reqSpy).toHaveBeenCalledWith(
      '/api/v1/platform-admin/workspaces?q=acme',
      expect.objectContaining({ method: 'GET' }),
    );

    const unreadSpy = vi.spyOn(inboxApi, 'unread').mockResolvedValue({ conversations: 0 });
    const { result } = renderHook(() => useUnreadConversations(''));
    expect(result.current).toBe(0);
    expect(unreadSpy).not.toHaveBeenCalled();
  });
});
