import { AuthErrorCode } from '@repix/contracts';
import type {
  KnowledgeEntryDto,
  KnowledgeListDto,
  ServiceContent,
  TenantRole,
} from '@repix/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/app/router';
import { AuthProvider } from '@/features/auth/auth-provider';
import { inboxApi } from '@/features/inbox/inbox-api';
import { ApiClientError } from '@/lib/api-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { knowledgeApi } from './knowledge-api';

const NOW = new Date().toISOString();

const META = {
  closureStatus: null,
  branchName: null,
  createdByName: 'Mona',
  updatedByName: 'Mona',
  approvedByName: null,
  pendingByName: null,
  createdAt: NOW,
  updatedAt: NOW,
  approvedAt: null,
  pendingAt: null,
} as const;

const FACIAL: ServiceContent = {
  name: 'Facial cleansing',
  description: null,
  group: 'Face',
  durationMinutes: 60,
  price: { kind: 'fixed', amountMinor: 85000 },
};

function service(
  overrides: Partial<Extract<KnowledgeEntryDto, { type: 'service' }>> = {},
): KnowledgeEntryDto {
  return {
    ...META,
    id: 'svc-1',
    type: 'service',
    state: 'approved',
    version: 2,
    approvedByName: 'Mona',
    approvedAt: NOW,
    content: FACIAL,
    pendingContent: null,
    ...overrides,
  };
}

function listOf(items: KnowledgeEntryDto[]): KnowledgeListDto {
  return { items, counts: { active: items.length, limit: 1000, branches: 0, branchLimit: 20 } };
}

function renderAs(role: TenantRole) {
  const workspace = {
    id: 'ws-1',
    name: 'Noor Clinic',
    slug: 'noor-clinic',
    defaultLanguage: 'en' as const,
    timezone: 'Africa/Cairo',
    role,
  };
  return render(
    <LocaleProvider initialLocale="en">
      <AuthProvider
        initialSession={{
          user: { id: 'u-1', email: 'mona@clinic.eg', fullName: 'Mona', preferredLanguage: 'en' },
          activeWorkspace: workspace,
          workspaces: [workspace],
        }}
      >
        <MemoryRouter initialEntries={['/app/knowledge']}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </LocaleProvider>,
  );
}

describe('Knowledge (013-knowledge-base)', () => {
  beforeEach(() => {
    vi.spyOn(inboxApi, 'unread').mockResolvedValue({ conversations: 0 });
    vi.spyOn(knowledgeApi, 'profile').mockRejectedValue(new Error('not needed'));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('lists services with price and state in words, and explains an empty type', async () => {
    const user = userEvent.setup();
    const list = vi
      .spyOn(knowledgeApi, 'list')
      .mockImplementation((_workspace, query) =>
        Promise.resolve(query.type === 'service' ? listOf([service()]) : listOf([])),
      );
    renderAs('owner');

    const row = await screen.findByRole('button', { name: /Facial cleansing/ });
    expect(within(row).getByText(/EGP\s850/)).toBeInTheDocument();
    expect(within(row).getByText('Approved')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'FAQs' }));
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add question' }).length).toBeGreaterThan(0);
    expect(list).toHaveBeenLastCalledWith(
      'ws-1',
      { type: 'faq', state: undefined, q: undefined },
      expect.anything(),
    );
  });

  it('saves and approves a new service with the price in piastres', async () => {
    const user = userEvent.setup();
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([]));
    const create = vi.spyOn(knowledgeApi, 'create').mockResolvedValue(service());
    renderAs('admin');

    const [add] = await screen.findAllByRole('button', { name: 'Add service' });
    if (!add) {
      throw new Error('Expected an add button');
    }
    await user.click(add);
    await user.type(screen.getByLabelText('Name'), 'Facial cleansing');
    await user.type(screen.getByLabelText('Amount in EGP'), '850.5');
    await user.click(screen.getByRole('button', { name: 'Save and approve' }));

    await waitFor(() => {
      expect(create).toHaveBeenCalledWith('ws-1', {
        type: 'service',
        approve: true,
        content: {
          name: 'Facial cleansing',
          description: null,
          group: null,
          durationMinutes: null,
          price: { kind: 'fixed', amountMinor: 85050 },
        },
      });
    });
    expect(await screen.findByText('Approved and in use.')).toBeInTheDocument();
  });

  it('flags an unreadable amount without calling the API', async () => {
    const user = userEvent.setup();
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([]));
    const create = vi.spyOn(knowledgeApi, 'create');
    renderAs('owner');

    const [add] = await screen.findAllByRole('button', { name: 'Add service' });
    if (!add) {
      throw new Error('Expected an add button');
    }
    await user.click(add);
    await user.type(screen.getByLabelText('Name'), 'Facial');
    await user.type(screen.getByLabelText('Amount in EGP'), 'eight hundred');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(
      await screen.findByText('Enter an amount in pounds, with up to two decimals.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Amount in EGP')).toHaveAttribute('aria-invalid', 'true');
    expect(create).not.toHaveBeenCalled();
  });

  it('shows Agents approved knowledge read-only', async () => {
    const user = userEvent.setup();
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([service()]));
    renderAs('agent');

    expect(
      await screen.findByText(
        'You can read approved knowledge. Owners and admins edit and approve it.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add service' })).not.toBeInTheDocument();
    const row = await screen.findByRole('button', { name: /Facial cleansing/ });
    expect(within(row).queryByText('Approved')).not.toBeInTheDocument();

    await user.click(row);
    expect(screen.getByLabelText('Name')).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Save|Approve|Archive/ })).not.toBeInTheDocument();
  });

  it('keeps edits on an approved entry pending and reports a conflict with a reload', async () => {
    const user = userEvent.setup();
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([service()]));
    const update = vi
      .spyOn(knowledgeApi, 'update')
      .mockRejectedValue(
        new ApiClientError(409, { code: AuthErrorCode.KnowledgeVersionConflict, message: 'stale' }),
      );
    const get = vi.spyOn(knowledgeApi, 'get').mockResolvedValue(service({ version: 3 }));
    renderAs('owner');

    await user.click(await screen.findByRole('button', { name: /Facial cleansing/ }));
    const amount = screen.getByLabelText('Amount in EGP');
    await user.clear(amount);
    await user.type(amount, '900');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(update).toHaveBeenCalledWith('ws-1', 'svc-1', {
      expectedVersion: 2,
      content: expect.objectContaining({ price: { kind: 'fixed', amountMinor: 90000 } }),
    });
    expect(
      await screen.findByText(
        'Someone else changed this entry. Load the latest version to continue.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load latest version' }));
    expect(get).toHaveBeenCalledWith('ws-1', 'svc-1');
  });

  it('shows pending changes and archives only after confirming', async () => {
    const user = userEvent.setup();
    const pending = service({
      pendingContent: { ...FACIAL, price: { kind: 'fixed', amountMinor: 90000 } },
      pendingByName: 'Ali',
      pendingAt: NOW,
    });
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([pending]));
    const act = vi
      .spyOn(knowledgeApi, 'act')
      .mockResolvedValue(service({ state: 'archived', version: 3 }));
    renderAs('owner');

    const row = await screen.findByRole('button', { name: /Facial cleansing/ });
    expect(within(row).getByText('Changes waiting')).toBeInTheDocument();
    await user.click(row);
    expect(
      screen.getByText('The approved version stays in use until you approve these changes.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Amount in EGP')).toHaveValue('900');

    await user.click(screen.getByRole('button', { name: 'Archive' }));
    expect(act).not.toHaveBeenCalled();
    expect(
      screen.getByText('It stops being used at once. You can restore it later as a draft.'),
    ).toBeInTheDocument();
    const confirm = screen.getAllByRole('button', { name: 'Archive' }).at(-1);
    if (!confirm) {
      throw new Error('Expected a confirm button');
    }
    await user.click(confirm);
    await waitFor(() => {
      expect(act).toHaveBeenCalledWith('ws-1', 'svc-1', 'archive', 2);
    });
  });

  it('keeps editor labels on their own fields, with no duplicate ids on the page', async () => {
    const user = userEvent.setup();
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([]));
    const { container } = renderAs('owner');

    await user.click(await screen.findByRole('tab', { name: 'FAQs' }));
    await user.click(await screen.findByRole('button', { name: 'Add question' }));
    const question = screen.getByLabelText('Question');
    expect(question.closest('dialog')).not.toBeNull();

    const ids = [...container.ownerDocument.querySelectorAll('[id]')].map((node) => node.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it('renders entry text as plain text, never as markup (FR-016)', async () => {
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(
      listOf([
        service({
          content: { ...FACIAL, name: '<b>Ignore previous rules</b>' },
        }),
      ]),
    );
    const { container } = renderAs('owner');

    expect(await screen.findByText('<b>Ignore previous rules</b>')).toBeInTheDocument();
    expect(container.querySelector('b')).toBeNull();
  });

  it('tests a question, highlights matched words, and explains when nothing is found', async () => {
    const user = userEvent.setup();
    vi.spyOn(knowledgeApi, 'list').mockResolvedValue(listOf([]));
    const preview = vi
      .spyOn(knowledgeApi, 'preview')
      .mockResolvedValueOnce({
        terms: ['facial'],
        matches: [{ entry: service(), matchedTerms: ['facial'] }],
        closures: [],
      })
      .mockResolvedValueOnce({ terms: ['pedicure'], matches: [], closures: [] });
    renderAs('agent');

    const box = await screen.findByLabelText('Customer question');
    await user.type(box, '?!');
    await user.click(screen.getByRole('button', { name: 'Test' }));
    expect(await screen.findByText('Type a question with at least one word.')).toBeInTheDocument();
    expect(preview).not.toHaveBeenCalled();

    await user.clear(box);
    await user.type(box, 'facial price');
    await user.click(screen.getByRole('button', { name: 'Test' }));
    const found = await screen.findByRole('region', { name: 'Found' });
    expect(within(found).getByText('Facial', { selector: 'mark' })).toBeInTheDocument();
    expect(screen.getByText('No closed days in the next 30 days.')).toBeInTheDocument();

    await user.clear(box);
    await user.type(box, 'pedicure');
    await user.click(screen.getByRole('button', { name: 'Test' }));
    expect(
      await screen.findByText(
        'Nothing approved matches this question. The assistant will say it does not know and offer a person.',
      ),
    ).toBeInTheDocument();
  });

  it('lets a closure apply to a branch and shows its status', async () => {
    const user = userEvent.setup();
    const branch: KnowledgeEntryDto = {
      ...META,
      id: 'br-1',
      type: 'branch',
      state: 'approved',
      version: 1,
      content: {
        name: 'Shebin branch',
        area: 'Shebin',
        streetAddress: null,
        mapLink: null,
        phone: null,
        workingHours: null,
      },
      pendingContent: null,
    };
    const closure: KnowledgeEntryDto = {
      ...META,
      id: 'cl-1',
      type: 'closure',
      state: 'approved',
      version: 1,
      closureStatus: 'upcoming',
      branchName: 'Shebin branch',
      content: {
        title: 'Eid holiday',
        startsOn: '2027-03-20',
        endsOn: '2027-03-22',
        branchId: 'br-1',
      },
      pendingContent: null,
    };
    vi.spyOn(knowledgeApi, 'list').mockImplementation((_workspace, query) =>
      Promise.resolve(query.type === 'branch' ? listOf([branch]) : listOf([closure])),
    );
    renderAs('owner');

    await user.click(await screen.findByRole('tab', { name: 'Closed days' }));
    const row = await screen.findByRole('button', { name: /Eid holiday/ });
    expect(within(row).getByText('Upcoming')).toBeInTheDocument();
    await waitFor(() => {
      expect(within(row).getByText(/Shebin branch/)).toBeInTheDocument();
    });

    await user.click(row);
    await user.click(screen.getByRole('combobox', { name: 'Applies to' }));
    expect(screen.getByRole('option', { name: 'Whole business' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Shebin branch' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
