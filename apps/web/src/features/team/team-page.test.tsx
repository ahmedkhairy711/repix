import { AuthErrorCode } from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { authApi } from '@/features/auth/auth-api';
import { AuthProvider } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { teamApi } from './team-api';

const OWNER_WORKSPACE = {
  id: 'ws-clinic-1',
  name: 'Noor Clinic',
  slug: 'noor-clinic',
  defaultLanguage: 'en' as const,
  timezone: 'Africa/Cairo',
  role: 'owner' as const,
};

describe('TeamPage, AcceptInvitationPage & Pending Onboarding Invites (003-team-rbac)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('lets an Owner invite a teammate, view the one-time shareable link, update roles, filter by role pill, and revoke pending invites', async () => {
    const user = userEvent.setup();

    vi.spyOn(teamApi, 'listMembers').mockResolvedValue({
      items: [
        {
          id: 'mem-owner-1',
          userId: 'u-owner-1',
          email: 'ahmed@clinic.eg',
          fullName: 'Ahmed Khairy',
          avatarUrl: null,
          role: 'owner',
          joinedAt: '2026-10-31T10:00:00.000Z',
        },
        {
          id: 'mem-agent-2',
          userId: 'u-agent-2',
          email: 'mona@clinic.eg',
          fullName: 'Mona Adel',
          avatarUrl: null,
          role: 'agent',
          joinedAt: '2026-10-31T11:00:00.000Z',
        },
      ],
    });

    vi.spyOn(teamApi, 'listWorkspaceInvitations').mockResolvedValue({
      items: [],
    });

    const createInviteSpy = vi.spyOn(teamApi, 'createInvitation').mockResolvedValue({
      id: 'inv-new-1',
      workspaceId: OWNER_WORKSPACE.id,
      email: 'sara@clinic.eg',
      role: 'agent',
      status: 'pending',
      invitedByName: 'Ahmed Khairy',
      expiresAt: '2026-11-08T10:00:00.000Z',
      createdAt: '2026-11-01T00:00:00.000Z',
      inviteUrl: 'http://localhost:5173/invitations/accept?token=valid-token-1234567890',
    });

    const updateRoleSpy = vi.spyOn(teamApi, 'updateMemberRole').mockResolvedValue({
      id: 'mem-agent-2',
      userId: 'u-agent-2',
      email: 'mona@clinic.eg',
      fullName: 'Mona Adel',
      avatarUrl: null,
      role: 'admin',
      joinedAt: '2026-10-31T11:00:00.000Z',
    });

    const revokeInviteSpy = vi.spyOn(teamApi, 'revokeInvitation').mockResolvedValue(undefined);

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-owner-1',
              email: 'ahmed@clinic.eg',
              fullName: 'Ahmed Khairy',
              preferredLanguage: 'en',
            },
            activeWorkspace: OWNER_WORKSPACE,
            workspaces: [OWNER_WORKSPACE],
          }}
        >
          <MemoryRouter initialEntries={['/app/team']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Mona Adel')).toBeInTheDocument();
    });

    // Sole Owner's own role selector is protected
    expect(screen.getByLabelText(/role for ahmed khairy/i)).toBeDisabled();

    // Update Mona from Agent -> Admin
    await user.click(screen.getByLabelText(/role for mona adel/i));
    await user.click(screen.getByRole('option', { name: 'Admin' }));
    await waitFor(() => {
      expect(updateRoleSpy).toHaveBeenCalledWith('ws-clinic-1', 'mem-agent-2', { role: 'admin' });
    });

    // Invite Sara as Agent and verify one-time shareable link appears
    await user.type(screen.getByLabelText(/teammate google email/i), 'Sara@Clinic.eg');
    await user.click(screen.getByRole('button', { name: /create invitation/i }));

    await waitFor(() => {
      expect(createInviteSpy).toHaveBeenCalledWith('ws-clinic-1', {
        email: 'sara@clinic.eg',
        role: 'agent',
      });
    });

    expect(
      screen.getByText('http://localhost:5173/invitations/accept?token=valid-token-1234567890'),
    ).toBeInTheDocument();

    // Revoke the pending invitation
    await user.click(screen.getByRole('button', { name: /revoke/i }));
    await waitFor(() => {
      expect(revokeInviteSpy).toHaveBeenCalledWith('ws-clinic-1', 'inv-new-1');
    });
    expect(screen.getByText(/no pending invitations right now/i)).toBeInTheDocument();
  });

  it('asks for confirmation before removing a member and keeps them on cancel', async () => {
    const user = userEvent.setup();
    vi.spyOn(teamApi, 'listMembers').mockResolvedValue({
      items: [
        {
          id: 'mem-owner-1',
          userId: 'u-owner-1',
          email: 'ahmed@clinic.eg',
          fullName: 'Ahmed Khairy',
          avatarUrl: null,
          role: 'owner',
          joinedAt: '2026-10-31T10:00:00.000Z',
        },
        {
          id: 'mem-agent-2',
          userId: 'u-agent-2',
          email: 'mona@clinic.eg',
          fullName: 'Mona Adel',
          avatarUrl: null,
          role: 'agent',
          joinedAt: '2026-10-31T11:00:00.000Z',
        },
      ],
    });
    vi.spyOn(teamApi, 'listWorkspaceInvitations').mockResolvedValue({ items: [] });
    const revokeMemberSpy = vi.spyOn(teamApi, 'revokeMember').mockResolvedValue(undefined);
    vi.spyOn(authApi, 'getSession').mockResolvedValue({
      user: {
        id: 'u-owner-1',
        email: 'ahmed@clinic.eg',
        fullName: 'Ahmed Khairy',
        preferredLanguage: 'en',
      },
      activeWorkspace: OWNER_WORKSPACE,
      workspaces: [OWNER_WORKSPACE],
    });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider>
          <MemoryRouter initialEntries={['/app/team']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await user.click(await screen.findByRole('button', { name: /remove mona adel/i }));
    expect(revokeMemberSpy).not.toHaveBeenCalled();

    await user.click(screen.getByText('Cancel'));
    expect(revokeMemberSpy).not.toHaveBeenCalled();
    expect(screen.getByText('Mona Adel')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /remove mona adel/i }));
    await user.click(screen.getByText('Remove'));
    await waitFor(() => {
      expect(revokeMemberSpy).toHaveBeenCalledWith('ws-clinic-1', 'mem-agent-2');
    });
    await waitFor(() => {
      expect(screen.queryByText('Mona Adel')).not.toBeInTheDocument();
    });
  });

  it('renders read-only Arabic RTL directory for an Agent without invite or remove controls', async () => {
    const listInvitesSpy = vi.spyOn(teamApi, 'listWorkspaceInvitations');
    vi.spyOn(teamApi, 'listMembers').mockResolvedValue({
      items: [
        {
          id: 'mem-1',
          userId: 'u-owner',
          email: 'owner@clinic.eg',
          fullName: 'أحمد خيري',
          avatarUrl: null,
          role: 'owner',
          joinedAt: '2026-10-31T10:00:00.000Z',
        },
        {
          id: 'mem-2',
          userId: 'u-agent',
          email: 'sara@clinic.eg',
          fullName: 'سارة حسن',
          avatarUrl: null,
          role: 'agent',
          joinedAt: '2026-10-31T12:00:00.000Z',
        },
      ],
    });

    const agentWorkspace = {
      ...OWNER_WORKSPACE,
      defaultLanguage: 'ar' as const,
      role: 'agent' as const,
    };

    render(
      <LocaleProvider initialLocale="ar">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-agent',
              email: 'sara@clinic.eg',
              fullName: 'سارة حسن',
              preferredLanguage: 'ar',
            },
            activeWorkspace: agentWorkspace,
            workspaces: [agentWorkspace],
          }}
        >
          <MemoryRouter initialEntries={['/app/team']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    expect(document.documentElement.dir).toBe('rtl');

    await waitFor(() => {
      expect(screen.getByText('أحمد خيري')).toBeInTheDocument();
    });

    expect(screen.getByRole('status')).toHaveTextContent(/تمتلك صلاحية موظف/i);
    expect(listInvitesSpy).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/بريد Google للعضو/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /إزالة/i })).not.toBeInTheDocument();
  });

  it('preserves returnTo on /invitations/accept when unauthenticated and handles email mismatch & acceptance when authenticated', async () => {
    const user = userEvent.setup();
    const startSpy = vi.spyOn(authApi, 'startGoogleSignIn').mockImplementation(() => {});
    const token = 'invite-token-abcdef1234567890';

    const { unmount } = render(
      <LocaleProvider initialLocale="en">
        <AuthProvider skipInitialFetch>
          <MemoryRouter initialEntries={[`/invitations/accept?token=${token}`]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await user.click(
      await screen.findByRole('button', { name: /continue with google to accept/i }),
    );
    expect(startSpy).toHaveBeenCalledWith('en', `/invitations/accept?token=${token}`);

    unmount();

    const acceptSpy = vi
      .spyOn(teamApi, 'acceptInvitationByToken')
      .mockRejectedValueOnce(
        new ApiClientError(403, {
          code: AuthErrorCode.InvitationEmailMismatch,
          message: 'Email mismatch',
        }),
      )
      .mockResolvedValueOnce({
        user: {
          id: 'u-sara',
          email: 'sara@clinic.eg',
          fullName: 'Sara Hassan',
          preferredLanguage: 'en',
        },
        activeWorkspace: { ...OWNER_WORKSPACE, role: 'agent' },
        workspaces: [{ ...OWNER_WORKSPACE, role: 'agent' }],
      });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-sara',
              email: 'sara@clinic.eg',
              fullName: 'Sara Hassan',
              preferredLanguage: 'en',
            },
            activeWorkspace: null,
            workspaces: [],
          }}
        >
          <MemoryRouter initialEntries={[`/invitations/accept?token=${token}`]}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await user.click(screen.getByRole('button', { name: /accept & join workspace/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/different email address/i);
    });

    await user.click(screen.getByRole('button', { name: /accept & join workspace/i }));
    await waitFor(() => {
      expect(acceptSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });
  });

  it('shows 1-click pending workspace invitations on /onboarding/workspace and joins immediately', async () => {
    const user = userEvent.setup();

    vi.spyOn(teamApi, 'listMyPendingInvitations').mockResolvedValue({
      items: [
        {
          id: 'inv-pending-99',
          workspaceId: OWNER_WORKSPACE.id,
          workspaceName: 'Noor Clinic',
          workspaceSlug: 'noor-clinic',
          email: 'sara@clinic.eg',
          role: 'agent',
          invitedByName: 'Ahmed Khairy',
          expiresAt: '2026-11-08T00:00:00.000Z',
        },
      ],
    });

    const acceptByIdSpy = vi.spyOn(teamApi, 'acceptInvitationById').mockResolvedValue({
      user: {
        id: 'u-sara',
        email: 'sara@clinic.eg',
        fullName: 'Sara Hassan',
        preferredLanguage: 'en',
      },
      activeWorkspace: { ...OWNER_WORKSPACE, role: 'agent' },
      workspaces: [{ ...OWNER_WORKSPACE, role: 'agent' }],
    });

    render(
      <LocaleProvider initialLocale="en">
        <AuthProvider
          initialSession={{
            user: {
              id: 'u-sara',
              email: 'sara@clinic.eg',
              fullName: 'Sara Hassan',
              preferredLanguage: 'en',
            },
            activeWorkspace: null,
            workspaces: [],
          }}
        >
          <MemoryRouter initialEntries={['/onboarding/workspace']}>
            <AppRoutes />
          </MemoryRouter>
        </AuthProvider>
      </LocaleProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/you have pending team invitations/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Noor Clinic')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /accept & join workspace/i }));

    await waitFor(() => {
      expect(acceptByIdSpy).toHaveBeenCalledWith('inv-pending-99');
      expect(screen.getByRole('heading', { name: /your workspace is ready/i })).toBeInTheDocument();
    });
  });
});
