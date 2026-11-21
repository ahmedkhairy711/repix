import { AiHandoffReason, AuthErrorCode } from '@repix/contracts';
import type { ConversationDetailDto, ConversationSummaryDto, MessageDto } from '@repix/contracts';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { AuthProvider } from '@/features/auth/auth-provider';
import { ApiClientError } from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { inboxApi } from './inbox-api';

const WORKSPACE = {
  id: 'ws-1',
  name: 'Noor Clinic',
  slug: 'noor-clinic',
  defaultLanguage: 'en' as const,
  timezone: 'Africa/Cairo',
  role: 'agent' as const,
};

const NOW = new Date().toISOString();

function summary(overrides: Partial<ConversationSummaryDto> = {}): ConversationSummaryDto {
  return {
    id: 'conv-1',
    status: 'open',
    version: 1,
    channel: { id: 'ch-1', provider: 'whatsapp', displayName: 'Noor WhatsApp' },
    contact: { id: 'ct-1', displayName: 'Mona Adel', externalContactId: '201000000001' },
    lastMessage: {
      text: 'Are you open today?',
      type: 'text',
      attachmentKind: null,
      direction: 'inbound',
      occurredAt: NOW,
    },
    lastMessageAt: NOW,
    replyWindowClosesAt: NOW,
    replyWindowOpen: true,
    unreadCount: 0,
    ...overrides,
  };
}

function message(overrides: Partial<MessageDto> = {}): MessageDto {
  return {
    id: 'msg-1',
    direction: 'inbound',
    source: 'customer',
    type: 'text',
    text: 'Are you open today?',
    attachments: [],
    deliveryStatus: null,
    deliveryErrorCode: null,
    sentByName: null,
    sentByAvatarUrl: null,
    occurredAt: NOW,
    ...overrides,
  };
}

function detail(
  conversation: ConversationSummaryDto,
  messages: MessageDto[] = [message()],
): ConversationDetailDto {
  return { conversation, messages };
}

function renderInbox(path = '/app/inbox') {
  return render(
    <LocaleProvider initialLocale="en">
      <AuthProvider
        initialSession={{
          user: {
            id: 'u-1',
            email: 'mona@clinic.eg',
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

describe('InboxPage (010-unified-inbox)', () => {
  beforeEach(() => {
    vi.spyOn(inboxApi, 'unread').mockResolvedValue({ conversations: 0 });
    vi.spyOn(inboxApi, 'markRead').mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('opens a conversation, shows delivery state in words, and sends a reply once', async () => {
    const user = userEvent.setup();
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [summary()], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(
      detail(summary(), [
        message(),
        message({
          id: 'msg-2',
          direction: 'outbound',
          source: 'agent',
          text: 'Yes, until 10 pm.',
          deliveryStatus: 'read',
          sentByName: 'Agent Sara',
          sentByAvatarUrl: 'https://lh3.googleusercontent.com/a/agent-sara',
        }),
      ]),
    );
    const sendSpy = vi.spyOn(inboxApi, 'send').mockResolvedValue(
      message({
        id: 'msg-3',
        direction: 'outbound',
        source: 'agent',
        text: 'See you soon.',
        deliveryStatus: 'pending',
        sentByName: 'Agent Sara',
      }),
    );

    renderInbox();
    await user.click(await screen.findByRole('button', { name: /Mona Adel/ }));

    const thread = await screen.findByRole('heading', { name: 'Mona Adel' });
    expect(thread).toBeInTheDocument();
    expect(screen.getByText('Read')).toBeInTheDocument();
    expect(
      document.querySelector('img[src="https://lh3.googleusercontent.com/a/agent-sara"]'),
    ).not.toBeNull();
    expect(screen.getByText('+201000000001')).toBeInTheDocument();

    const composer = screen.getByLabelText('Reply');
    await user.type(composer, '  See you soon.  {Enter}');

    await waitFor(() => {
      expect(screen.getByText('See you soon.')).toBeInTheDocument();
    });
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith(
      'ws-1',
      'conv-1',
      expect.objectContaining({ text: 'See you soon.', clientMessageId: expect.any(String) }),
    );
    expect(screen.getByText('Sending')).toBeInTheDocument();
    expect(composer).toHaveValue('');
  });

  it('replaces the composer with an explanation when the reply window has closed', async () => {
    const closed = summary({ replyWindowOpen: false });
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [closed], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(detail(closed));

    renderInbox('/app/inbox?c=conv-1');

    expect(await screen.findByText(/24-hour reply window has closed/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Reply')).not.toBeInTheDocument();
  });

  it('keeps the draft and explains a rejected reply', async () => {
    const user = userEvent.setup();
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [summary()], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(detail(summary()));
    vi.spyOn(inboxApi, 'send').mockRejectedValue(
      new ApiClientError(409, { code: AuthErrorCode.ChannelUnavailable, message: 'Disconnected' }),
    );

    renderInbox('/app/inbox?c=conv-1');
    await user.type(await screen.findByLabelText('Reply'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(
      await screen.findByText('This channel is disconnected, so replies cannot be sent.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Reply')).toHaveValue('Hello');
  });

  it('shows a failed reply with a way to send it again', async () => {
    const user = userEvent.setup();
    const failed = message({
      id: 'msg-9',
      direction: 'outbound',
      source: 'agent',
      text: 'Hello',
      deliveryStatus: 'failed',
      sentByName: 'Agent Sara',
    });
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [summary()], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(detail(summary(), [failed]));
    const retrySpy = vi
      .spyOn(inboxApi, 'retry')
      .mockResolvedValue({ ...failed, deliveryStatus: 'pending' });

    renderInbox('/app/inbox?c=conv-1');
    expect(await screen.findByText('Not sent')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send again' }));

    expect(retrySpy).toHaveBeenCalledWith('ws-1', 'conv-1', 'msg-9');
    expect(await screen.findByText('Sending')).toBeInTheDocument();
  });

  it('shows empty, filtered-empty, and error states', async () => {
    const user = userEvent.setup();
    const listSpy = vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [], nextCursor: null });

    renderInbox();
    expect(await screen.findByText('No open conversations')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Closed' }));
    expect(await screen.findByText('No closed conversations')).toBeInTheDocument();
    expect(listSpy).toHaveBeenLastCalledWith(
      'ws-1',
      { status: 'closed', q: undefined },
      expect.anything(),
    );

    listSpy.mockRejectedValue(new Error('offline'));
    await user.click(screen.getByRole('tab', { name: 'Pending' }));
    const alert = await screen.findByText('We could not load conversations.');
    expect(alert).toBeInTheDocument();

    listSpy.mockResolvedValue({ items: [summary({ status: 'pending' })], nextCursor: null });
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    const list = await screen.findByRole('list');
    expect(within(list).getByText('Mona Adel')).toBeInTheDocument();
  });

  it('highlights unread conversations, counts them in the menu and title, and marks them read', async () => {
    const user = userEvent.setup();
    vi.mocked(inboxApi.unread).mockResolvedValue({ conversations: 1 });
    vi.spyOn(inboxApi, 'list').mockResolvedValue({
      items: [summary({ unreadCount: 3 })],
      nextCursor: null,
    });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(detail(summary({ unreadCount: 3 })));

    renderInbox();

    const badge = await screen.findByText('3');
    expect(badge.closest('button')).toHaveTextContent(/Mona Adel.*3 unread messages/);
    await waitFor(() => {
      expect(document.title).toBe('(1) Repix');
    });
    const navLink = screen.getByRole('link', { name: /Inbox/ });
    expect(within(navLink).getByText('1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mona Adel/ }));
    await waitFor(() => {
      expect(inboxApi.markRead).toHaveBeenCalledWith('ws-1', 'conv-1');
    });
  });

  it('shows photos inline from the API and explains when one is gone', async () => {
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [summary()], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(
      detail(summary(), [
        message({
          type: 'attachment',
          text: 'The prescription',
          attachments: [{ kind: 'image', mimeType: 'image/jpeg' }],
        }),
      ]),
    );

    renderInbox('/app/inbox?c=conv-1');

    const image = await screen.findByRole('img', { name: 'Photo' });
    expect(image).toHaveAttribute(
      'src',
      '/api/v1/workspaces/ws-1/conversations/conv-1/messages/msg-1/attachments/0',
    );
    expect(screen.getByRole('link', { name: 'Open photo' })).toHaveAttribute('target', '_blank');

    fireEvent.error(image);
    expect(await screen.findByText('Photo no longer available')).toBeInTheDocument();
  });

  it('shows what was sent in the list, like Photo, when there is no caption', async () => {
    vi.spyOn(inboxApi, 'list').mockResolvedValue({
      items: [
        summary({
          lastMessage: {
            text: null,
            type: 'attachment',
            attachmentKind: 'image',
            direction: 'inbound',
            occurredAt: NOW,
          },
        }),
      ],
      nextCursor: null,
    });

    renderInbox();

    const row = await screen.findByRole('button', { name: /Mona Adel/ });
    expect(within(row).getByText('Photo')).toBeInTheDocument();
  });

  it('drafts a grounded AI reply into the composer with cited knowledge sources and handles handoff safely', async () => {
    const user = userEvent.setup();
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [summary()], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(detail(summary()));
    const suggestSpy = vi
      .spyOn(inboxApi, 'suggestAiReply')
      .mockResolvedValueOnce({
        conversationId: 'conv-1',
        conversationVersion: 1,
        suggestedReply: 'Yes! We are open daily until 10 PM.',
        grounded: true,
        handoffRecommended: false,
        handoffReason: AiHandoffReason.None,
        sources: [{ id: 'kb-1', type: 'faq', title: 'Opening hours' }],
        extractedLeadSignals: { phone: null },
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        latencyMs: 120,
      })
      .mockResolvedValueOnce({
        conversationId: 'conv-1',
        conversationVersion: 1,
        suggestedReply: null,
        grounded: false,
        handoffRecommended: true,
        handoffReason: AiHandoffReason.NoGroundedKnowledge,
        sources: [],
        extractedLeadSignals: { phone: null },
        provider: null,
        model: null,
        latencyMs: 15,
      });

    renderInbox('/app/inbox?c=conv-1');

    const aiButton = await screen.findByRole('button', { name: 'AI Draft' });
    await user.click(aiButton);

    await waitFor(() => {
      expect(screen.getByLabelText('Reply')).toHaveValue('Yes! We are open daily until 10 PM.');
    });
    expect(screen.getByText('Opening hours')).toBeInTheDocument();
    expect(suggestSpy).toHaveBeenCalledWith('ws-1', 'conv-1', { expectedVersion: 1 });

    await user.click(aiButton);
    expect(
      await screen.findByText(/No approved knowledge entry covers this question yet/),
    ).toBeInTheDocument();
  });

  it('shows Repix AI sender label on AI messages and lets agents resume paused AI', async () => {
    const user = userEvent.setup();
    const pausedSummary = summary({ aiPaused: true, aiPauseReason: 'agent_takeover', version: 2 });
    vi.spyOn(inboxApi, 'list').mockResolvedValue({ items: [pausedSummary], nextCursor: null });
    vi.spyOn(inboxApi, 'get').mockResolvedValue(
      detail(pausedSummary, [
        message(),
        message({
          id: 'msg-ai-1',
          direction: 'outbound',
          source: 'ai',
          text: 'We are open until 10 PM.',
          deliveryStatus: 'sent',
        }),
      ]),
    );
    const updateAiStateSpy = vi.spyOn(inboxApi, 'updateAiState').mockResolvedValue({
      ...pausedSummary,
      aiPaused: false,
      aiPauseReason: null,
      version: 3,
    });

    renderInbox('/app/inbox?c=conv-1');

    expect(await screen.findByText('Repix AI')).toBeInTheDocument();
    const resumeButton = screen.getByRole('button', { name: 'Resume AI' });
    await user.click(resumeButton);

    await waitFor(() => {
      expect(updateAiStateSpy).toHaveBeenCalledWith('ws-1', 'conv-1', {
        aiPaused: false,
        expectedVersion: 2,
      });
    });
  });
});
