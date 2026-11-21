import { ChannelProviderKind, ChannelStatus, LanguageCode, TenantRole } from '@repix/contracts';
import type { ChannelDto, SessionStateDto } from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as authProvider from '@/features/auth/auth-provider';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { channelsApi } from './channels-api';
import { ChannelsPage } from './channels-page';

function makeSession(role: TenantRole): SessionStateDto {
  return {
    user: {
      id: 'user-1',
      email: 'owner@clinic.eg',
      fullName: 'Sara Ahmed',
      preferredLanguage: LanguageCode.English,
    },
    activeWorkspace: {
      id: 'ws-1',
      name: 'Noor Clinic',
      slug: 'noor-clinic',
      defaultLanguage: LanguageCode.English,
      timezone: 'Africa/Cairo',
      role,
    },
    workspaces: [],
  };
}

function renderChannelsPage(role: TenantRole) {
  vi.spyOn(authProvider, 'useAuth').mockReturnValue({
    status: 'authenticated',
    session: makeSession(role),
    startGoogleSignIn: vi.fn<authProvider.AuthContextValue['startGoogleSignIn']>(),
    logout: vi.fn<authProvider.AuthContextValue['logout']>().mockResolvedValue(undefined),
    createWorkspace: vi.fn<authProvider.AuthContextValue['createWorkspace']>(),
    switchWorkspace: vi.fn<authProvider.AuthContextValue['switchWorkspace']>(),
    applySession: vi.fn<authProvider.AuthContextValue['applySession']>(),
    refreshSession: vi
      .fn<authProvider.AuthContextValue['refreshSession']>()
      .mockResolvedValue(undefined),
  });

  return render(
    <LocaleProvider initialLocale={LanguageCode.English}>
      <ChannelsPage />
    </LocaleProvider>,
  );
}

const MESSENGER_CHANNEL: ChannelDto = {
  id: 'ch-msgr-1',
  workspaceId: 'ws-1',
  provider: ChannelProviderKind.Messenger,
  externalAccountId: '880000000000001',
  displayName: 'Noor Clinic Messenger',
  status: ChannelStatus.Connected,
  statusErrorCode: null,
  lastCheckedAt: null,
  connectedAt: '2026-11-21T10:00:00.000Z',
};

describe('ChannelsPage (023-messenger-channel-provider)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lets Owners connect a Messenger Page, refresh health, and disconnect safely', async () => {
    const user = userEvent.setup();
    vi.spyOn(channelsApi, 'list').mockResolvedValue({ items: [] });
    const connectSpy = vi.spyOn(channelsApi, 'connect').mockResolvedValue(MESSENGER_CHANNEL);
    const refreshSpy = vi.spyOn(channelsApi, 'refresh').mockResolvedValue({
      ...MESSENGER_CHANNEL,
      lastCheckedAt: '2026-11-21T10:05:00.000Z',
    });
    const disconnectSpy = vi.spyOn(channelsApi, 'disconnect').mockResolvedValue({
      ...MESSENGER_CHANNEL,
      status: ChannelStatus.Disconnected,
    });

    renderChannelsPage(TenantRole.Owner);

    await waitFor(() => {
      expect(screen.getByText(/No channels connected yet/)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: 'Messenger' }));
    await user.type(screen.getByLabelText(/Facebook Page ID/i), '880000000000001');
    await user.type(screen.getByLabelText(/Display name/i), 'Noor Clinic Messenger');
    await user.type(screen.getByPlaceholderText('EAA...'), 'EAA-test-page-token-001');
    await user.click(screen.getByRole('button', { name: /Connect channel/i }));

    await waitFor(() => {
      expect(screen.getByText('Noor Clinic Messenger')).toBeInTheDocument();
    });
    expect(connectSpy).toHaveBeenCalledWith('ws-1', {
      provider: ChannelProviderKind.Messenger,
      externalAccountId: '880000000000001',
      displayName: 'Noor Clinic Messenger',
      accessToken: 'EAA-test-page-token-001',
    });

    await user.click(screen.getByRole('button', { name: /Check status/i }));
    await waitFor(() => {
      expect(refreshSpy).toHaveBeenCalledWith('ws-1', 'ch-msgr-1');
    });

    await user.click(screen.getByRole('button', { name: /Disconnect/i }));
    const confirmButtons = screen.getAllByRole('button', { name: /Disconnect/i });
    const confirmBtn = confirmButtons.at(-1);
    expect(confirmBtn).toBeDefined();
    if (confirmBtn) {
      await user.click(confirmBtn);
    }

    await waitFor(() => {
      expect(disconnectSpy).toHaveBeenCalledWith('ws-1', 'ch-msgr-1');
    });
  });

  it('shows read-only channels list without connect or disconnect controls for Agents', async () => {
    vi.spyOn(channelsApi, 'list').mockResolvedValue({ items: [MESSENGER_CHANNEL] });

    renderChannelsPage(TenantRole.Agent);

    await waitFor(() => {
      expect(screen.getByText('Noor Clinic Messenger')).toBeInTheDocument();
    });
    expect(screen.getByText('Read-only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Connect channel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Disconnect/i })).not.toBeInTheDocument();
  });
});
