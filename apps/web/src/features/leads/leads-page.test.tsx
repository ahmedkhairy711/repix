import { AuthErrorCode } from '@repix/contracts';
import type { ConversationDetailDto, LeadDetailDto, LeadDto } from '@repix/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { AuthProvider } from '@/features/auth/auth-provider';
import { inboxApi } from '@/features/inbox/inbox-api';
import { ApiClientError } from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { leadsApi } from './leads-api';

const WORKSPACE = {
  id: 'ws-1',
  name: 'Noor Clinic',
  slug: 'noor-clinic',
  defaultLanguage: 'en' as const,
  timezone: 'Africa/Cairo',
  role: 'agent' as const,
};
const NOW = new Date().toISOString();

function lead(overrides: Partial<LeadDto> = {}): LeadDto {
  return {
    id: 'lead-1',
    status: 'new',
    version: 1,
    interest: 'Teeth whitening',
    conversationId: 'conv-1',
    contact: { displayName: 'Mona Adel', externalContactId: '201000000001' },
    channel: { provider: 'whatsapp' },
    createdByName: 'Agent Sara',
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function leadDetail(overrides: Partial<LeadDto> = {}): LeadDetailDto {
  return {
    lead: lead(overrides),
    activities: [
      {
        id: 'act-1',
        type: 'created',
        fromStatus: null,
        toStatus: 'new',
        body: null,
        actorName: 'Agent Sara',
        createdAt: NOW,
      },
    ],
  };
}

const conversation: ConversationDetailDto = {
  conversation: {
    id: 'conv-1',
    status: 'open',
    version: 1,
    channel: { id: 'ch-1', provider: 'whatsapp', displayName: 'Noor WhatsApp' },
    contact: { id: 'ct-1', displayName: 'Mona Adel', externalContactId: '201000000001' },
    lastMessage: null,
    lastMessageAt: NOW,
    replyWindowClosesAt: NOW,
    replyWindowOpen: true,
    unreadCount: 0,
  },
  messages: [],
};

function renderAt(path: string) {
  return render(
    <LocaleProvider initialLocale="en">
      <AuthProvider
        initialSession={{
          user: {
            id: 'u-1',
            email: 'sara@clinic.eg',
            fullName: 'Agent Sara',
            preferredLanguage: 'en',
          },
          activeWorkspace: WORKSPACE,
          workspaces: [WORKSPACE],
        }}
      >
        <MemoryRouter initialEntries={[path]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </LocaleProvider>,
  );
}

describe('Leads (012-leads)', () => {
  beforeEach(() => {
    vi.spyOn(inboxApi, 'unread').mockResolvedValue({ conversations: 0 });
    vi.spyOn(inboxApi, 'markRead').mockResolvedValue(undefined);
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(conversation);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('lists leads with their status in words and links each to its conversation', async () => {
    const user = userEvent.setup();
    const listSpy = vi.spyOn(leadsApi, 'list').mockResolvedValue({
      items: [lead(), lead({ id: 'lead-2', status: 'won', interest: null })],
    });

    renderAt('/app/leads');

    const rows = await screen.findAllByRole('link', { name: /Mona Adel/ });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveAttribute('href', '/app/inbox?c=conv-1&lead=1');
    const [, second] = rows;
    if (!second) {
      throw new Error('Expected a second lead row');
    }
    expect(within(second).getByText('Won')).toBeInTheDocument();
    expect(within(second).getByText('No interest noted')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Qualified' }));
    await waitFor(() => {
      expect(listSpy).toHaveBeenLastCalledWith('ws-1', 'qualified', expect.anything());
    });
  });

  it('explains an empty pipeline and points to the inbox', async () => {
    vi.spyOn(leadsApi, 'list').mockResolvedValue({ items: [] });

    renderAt('/app/leads');

    expect(await screen.findByText('No leads yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the inbox' })).toHaveAttribute(
      'href',
      '/app/inbox',
    );
  });

  it('creates a lead from a conversation, then updates status and adds a note', async () => {
    const user = userEvent.setup();
    vi.spyOn(leadsApi, 'forConversation').mockResolvedValue({ lead: null });
    const createSpy = vi.spyOn(leadsApi, 'create').mockResolvedValue(leadDetail());
    const updateSpy = vi
      .spyOn(leadsApi, 'update')
      .mockResolvedValue(leadDetail({ status: 'qualified', version: 2 }));
    const noteSpy = vi.spyOn(leadsApi, 'addNote').mockResolvedValue({
      ...leadDetail({ status: 'qualified', version: 2 }),
      activities: [
        {
          id: 'act-2',
          type: 'note_added',
          fromStatus: null,
          toStatus: null,
          body: 'Prefers evenings',
          actorName: 'Agent Sara',
          createdAt: NOW,
        },
      ],
    });

    renderAt('/app/inbox?c=conv-1');
    await user.click(await screen.findByRole('button', { name: 'Lead' }));

    await user.type(
      await screen.findByLabelText('What are they interested in?'),
      'Teeth whitening',
    );
    await user.click(screen.getByRole('button', { name: 'Create lead' }));
    expect(createSpy).toHaveBeenCalledWith('ws-1', 'conv-1', { interest: 'Teeth whitening' });
    expect(await screen.findByText('Created the lead')).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Lead status' }));
    await user.click(await screen.findByRole('option', { name: 'Qualified' }));
    expect(updateSpy).toHaveBeenCalledWith('ws-1', 'lead-1', {
      status: 'qualified',
      expectedVersion: 1,
    });

    await user.type(screen.getByLabelText('Add a note'), 'Prefers evenings');
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    expect(noteSpy).toHaveBeenCalledWith('ws-1', 'lead-1', { body: 'Prefers evenings' });
    expect(await screen.findByText('Prefers evenings')).toBeInTheDocument();
    expect(screen.getByLabelText('Add a note')).toHaveValue('');
  });

  it('shows the latest lead when someone else changed it first', async () => {
    const user = userEvent.setup();
    const forConversation = vi
      .spyOn(leadsApi, 'forConversation')
      .mockResolvedValue({ lead: leadDetail() });
    vi.spyOn(leadsApi, 'update').mockRejectedValue(
      new ApiClientError(409, { code: AuthErrorCode.LeadVersionConflict, message: 'Changed' }),
    );

    renderAt('/app/inbox?c=conv-1&lead=1');
    await user.click(await screen.findByRole('combobox', { name: 'Lead status' }));
    await user.click(await screen.findByRole('option', { name: 'Won' }));

    expect(
      await screen.findByText('Someone else changed this lead. The latest version is shown.'),
    ).toBeInTheDocument();
    expect(forConversation).toHaveBeenCalledTimes(2);
  });
});
