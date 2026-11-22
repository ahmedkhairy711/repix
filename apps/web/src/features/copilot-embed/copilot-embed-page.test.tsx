import {
  ActionHttpMethod,
  ActionRiskTier,
  ApprovalRequestStatus,
  CopilotRunStatus,
} from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CopilotEmbedPage } from './copilot-embed-page';
import { copilotEmbedApi, streamCopilotRun } from './copilot-sse-client';

vi.mock('./copilot-sse-client', () => ({
  streamCopilotRun: vi.fn<() => Promise<void>>(),
  copilotEmbedApi: {
    confirmExecution: vi.fn<() => Promise<unknown>>(),
    submitLocalResult: vi.fn<() => Promise<unknown>>(),
    listPendingApprovals: vi.fn<() => Promise<unknown>>(),
    decideApproval: vi.fn<() => Promise<unknown>>(),
  },
}));

describe('CopilotEmbedPage (018-embedded-copilot-widget)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    window.history.replaceState({}, '', '/');
  });

  it('initializes from query params, renders Action Confirmation Card from SSE, and confirms execution', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_123&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockImplementation((_base, _input, onEvent) => {
      onEvent({ event: 'run.started', data: { runId: 'run-1', sessionId: 'sess-1' } });
      onEvent({
        event: 'run.action_proposed',
        data: {
          executionId: 'exec-1',
          actionSlug: 'create_invoice',
          displayNameAr: 'إنشاء فاتورة',
          displayNameEn: 'Create Invoice',
          riskTier: ActionRiskTier.Tier1WriteLow,
          previewParams: { amount: 500, customer: 'Ahmed' },
          confirmationToken: 'tok-confirm-1',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
      return Promise.resolve();
    });
    vi.mocked(copilotEmbedApi.confirmExecution).mockResolvedValue({
      event: 'run.completed',
      data: {
        runId: 'run-1',
        status: CopilotRunStatus.Completed,
        actionSlug: 'create_invoice',
        message: 'Invoice #101 created successfully.',
      },
    });

    render(<CopilotEmbedPage />);

    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await userEvent.type(input, 'Create invoice for Ahmed for 500');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Quick review before running')).toBeInTheDocument();
    expect(screen.getByText('500')).toBeInTheDocument();
    expect(screen.getByText('Ahmed')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('500')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirm & Run' }));

    await waitFor(() => {
      expect(copilotEmbedApi.confirmExecution).toHaveBeenCalledWith(
        'https://api.repix.ai',
        'exec-1',
        expect.objectContaining({
          publicKey: 'pk_live_123',
          confirmationToken: 'tok-confirm-1',
        }),
      );
    });
    expect(await screen.findByText('Invoice #101 created successfully.')).toBeInTheDocument();
  });

  it('displays pending manager approvals in the Approvals tab and submits approval decision', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_123&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals)
      .mockResolvedValueOnce([
        {
          id: 'apr-1',
          systemId: 'sys-1',
          actionId: 'act-1',
          actionSlug: 'apply_discount',
          actionDisplayNameAr: 'تطبيق خصم',
          actionDisplayNameEn: 'Apply Discount',
          executionId: 'exec-9',
          requestedByExternalUserId: 'emp-42',
          requestedByName: 'Sara Sales',
          requiredApproverRoles: ['sales_manager'],
          summaryText: '20% discount requested for Order #88',
          redactedPayloadJson: { discount_pct: 20 },
          status: ApprovalRequestStatus.Pending,
          decidedByExternalUserId: null,
          decidedByWorkspaceUserId: null,
          decisionReason: null,
          decidedAt: null,
          expiresAt: new Date(Date.now() + 3600_000).toISOString(),
          createdAt: new Date().toISOString(),
        },
      ])
      .mockResolvedValue([]);
    vi.mocked(copilotEmbedApi.decideApproval).mockResolvedValue({
      approval: {
        id: 'apr-1',
        systemId: 'sys-1',
        actionId: 'act-1',
        actionSlug: 'apply_discount',
        actionDisplayNameAr: 'تطبيق خصم',
        actionDisplayNameEn: 'Apply Discount',
        executionId: 'exec-9',
        requestedByExternalUserId: 'emp-42',
        requestedByName: 'Sara Sales',
        requiredApproverRoles: ['sales_manager'],
        summaryText: '20% discount requested for Order #88',
        redactedPayloadJson: { discount_pct: 20 },
        status: ApprovalRequestStatus.Approved,
        decidedByExternalUserId: 'mgr-1',
        decidedByWorkspaceUserId: null,
        decisionReason: 'Approved',
        decidedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        createdAt: new Date().toISOString(),
      },
      executionEvent: null,
    });

    render(<CopilotEmbedPage />);

    const approvalsTab = await screen.findByRole('tab', { name: /Approvals \(1\)/i });
    await userEvent.click(approvalsTab);

    expect(await screen.findByText('20% discount requested for Order #88')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve & Execute' }));

    await waitFor(() => {
      expect(copilotEmbedApi.decideApproval).toHaveBeenCalledWith(
        'https://api.repix.ai',
        'apr-1',
        expect.objectContaining({ decision: 'approve' }),
      );
    });
  });

  it('merges run.message_delta and run.completed into a single bubble without duplicating direct replies', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_123&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockImplementation((_base, _input, onEvent) => {
      onEvent({ event: 'run.started', data: { runId: 'run-2', sessionId: 'sess-2' } });
      onEvent({
        event: 'run.message_delta',
        data: { delta: 'Sorry, I do not have a tool for deleting invoices.' },
      });
      onEvent({
        event: 'run.completed',
        data: {
          runId: 'run-2',
          status: CopilotRunStatus.Completed,
          message: 'Sorry, I do not have a tool for deleting invoices.',
        },
      });
      return Promise.resolve();
    });

    render(<CopilotEmbedPage />);

    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await userEvent.type(input, 'Delete all invoices');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    const matches = await screen.findAllByText(
      'Sorry, I do not have a tool for deleting invoices.',
    );
    expect(matches).toHaveLength(1);
  });

  it('renders schema-driven enum dropdowns, date inputs, and human labels in Confirmation Card', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_123&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockImplementation((_base, _input, onEvent) => {
      onEvent({ event: 'run.started', data: { runId: 'run-3', sessionId: 'sess-3' } });
      onEvent({
        event: 'run.action_proposed',
        data: {
          executionId: 'exec-3',
          actionSlug: 'create_sales_task',
          displayNameAr: 'إنشاء مهمة',
          displayNameEn: 'Create Sales Task',
          riskTier: ActionRiskTier.Tier1WriteLow,
          previewParams: {
            title: 'Call client',
            priority: 'high',
            due_date: '2026-12-01',
          },
          previewSchema: {
            type: 'object',
            required: ['title', 'priority'],
            properties: {
              title: { type: 'string', title: 'Task Title' },
              priority: {
                type: 'string',
                title: 'Priority Level',
                enum: ['low', 'medium', 'high'],
              },
              due_date: { type: 'string', format: 'date', title: 'Due Date' },
            },
          },
          confirmationToken: 'tok-confirm-3',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
      return Promise.resolve();
    });

    render(<CopilotEmbedPage />);
    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await userEvent.type(input, 'Create a high priority task');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    // Compact 1-click summary shows first without cluttered form inputs
    expect(await screen.findByText('Call client')).toBeInTheDocument();
    expect(screen.queryByText('create_sales_task')).not.toBeInTheDocument();

    // Clicking Edit reveals the smart schema-driven inputs
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }));

    const selectEl = await screen.findByLabelText(/Priority Level/i);
    expect(selectEl.tagName).toBe('SELECT');
    expect(selectEl).toHaveValue('high');

    const dateEl = screen.getByLabelText(/Due Date/i);
    expect(dateEl).toHaveAttribute('type', 'date');
    expect(dateEl).toHaveValue('2026-12-01');
  });

  it('renders datetime-local picker, localized Arabic labels, and AR/EN switcher without developer slugs', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_123&apiBaseUrl=https://api.repix.ai&locale=ar',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockImplementation((_base, _input, onEvent) => {
      onEvent({ event: 'run.started', data: { runId: 'run-ar', sessionId: 'sess-ar' } });
      onEvent({
        event: 'run.action_proposed',
        data: {
          executionId: 'exec-ar',
          actionSlug: 'create_sales_task',
          displayNameAr: 'إنشاء مهمة مبيعات جديدة',
          displayNameEn: 'Create Sales Task',
          riskTier: ActionRiskTier.Tier1WriteLow,
          previewParams: {
            due_date: '2026-11-22T12:00:00Z',
            type: 'general',
            title: 'اختبار Repix',
          },
          previewSchema: {
            type: 'object',
            required: ['title', 'type'],
            properties: {
              due_date: { type: 'string', description: 'ISO-8601 due date/time.' },
              type: { type: 'string', enum: ['general', 'call'] },
              title: { type: 'string', description: 'Task title.' },
            },
          },
          confirmationToken: 'tok-ar',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
      return Promise.resolve();
    });

    render(<CopilotEmbedPage />);
    const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
    await userEvent.type(input, 'أنشئ مهمة');
    await userEvent.click(screen.getByRole('button', { name: 'إرسال' }));

    // Compact 1-click summary shows clean Arabic labels and formatted values by default
    expect(await screen.findByText('تاريخ ووقت الاستحقاق')).toBeInTheDocument();
    expect(screen.getByText('عام')).toBeInTheDocument();
    expect(screen.queryByText('create_sales_task')).not.toBeInTheDocument();
    expect(screen.queryByText(/ISO-8601/i)).not.toBeInTheDocument();

    // Clicking "تعديل" opens the smart datetime-local picker & dropdown
    await userEvent.click(screen.getByRole('button', { name: 'تعديل' }));
    const dueInput = await screen.findByLabelText(/تاريخ ووقت الاستحقاق/i);
    expect(dueInput).toHaveAttribute('type', 'datetime-local');
    expect(screen.getByLabelText(/النوع/i)).toHaveValue('general');
    expect(screen.getByRole('option', { name: 'عام' })).toBeInTheDocument();

    // 1-click switch to English updates labels immediately
    await userEvent.click(screen.getByRole('button', { name: /Switch to English/i }));
    expect(await screen.findByLabelText(/Due Date & Time/i)).toHaveAttribute(
      'type',
      'datetime-local',
    );
  });

  it('chains multiple sequential Level 1 step.local_fetch hops and resets cleanly via New Chat button', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_chain&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    window.sessionStorage.clear();
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockImplementation((_base, _input, onEvent) => {
      onEvent({ event: 'run.started', data: { runId: 'run-chain', sessionId: 'sess-chain' } });
      onEvent({
        event: 'step.local_fetch',
        data: {
          executionId: 'exec-hop-1',
          idempotencyKey: 'idem-1',
          method: ActionHttpMethod.Get,
          path: '/api/v1/clients',
          query: { search: 'Ahmed' },
          headers: {},
          body: null,
          responseRootPath: 'data',
          outputAllowlist: ['id', 'name'],
          instructionSignature: 'sig-1',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      });
      return Promise.resolve();
    });

    vi.mocked(copilotEmbedApi.submitLocalResult)
      .mockResolvedValueOnce({
        event: 'step.local_fetch',
        data: {
          executionId: 'exec-hop-2',
          idempotencyKey: 'idem-2',
          method: ActionHttpMethod.Get,
          path: '/api/v1/shipments',
          query: { client_id: '15' },
          headers: {},
          body: null,
          responseRootPath: 'data',
          outputAllowlist: ['id', 'status'],
          instructionSignature: 'sig-2',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
        },
      })
      .mockResolvedValueOnce({
        event: 'run.completed',
        data: {
          runId: 'run-chain',
          status: CopilotRunStatus.Completed,
          message: 'Found 2 shipments for Ahmed Gaber.',
        },
      });

    render(<CopilotEmbedPage />);
    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await userEvent.type(input, 'Find shipments for Ahmed Gaber');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'REPIX_LOCAL_FETCH_RESULT',
          executionId: 'exec-hop-1',
          ok: true,
          httpStatus: 200,
          redactedData: [{ id: 15, name: 'Ahmed Gaber' }],
        },
      }),
    );

    await waitFor(() => {
      expect(copilotEmbedApi.submitLocalResult).toHaveBeenCalledWith(
        'https://api.repix.ai',
        'exec-hop-1',
        expect.objectContaining({ ok: true }),
      );
    });

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'REPIX_LOCAL_FETCH_RESULT',
          executionId: 'exec-hop-2',
          ok: true,
          httpStatus: 200,
          redactedData: [{ id: 101, status: 'in_transit' }],
        },
      }),
    );

    expect(await screen.findByText('Found 2 shipments for Ahmed Gaber.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'New chat' }));
    expect(screen.queryByText('Found 2 shipments for Ahmed Gaber.')).not.toBeInTheDocument();
  });

  it('auto-closes an unconfirmed proposal card as Skipped when the user sends a new request', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_skip&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun)
      .mockImplementationOnce((_base, _input, onEvent) => {
        onEvent({ event: 'run.started', data: { runId: 'run-1', sessionId: 'sess-skip' } });
        onEvent({
          event: 'run.action_proposed',
          data: {
            executionId: 'exec-old',
            actionSlug: 'create_sales_task',
            displayNameAr: 'إنشاء مهمة مبيعات جديدة',
            displayNameEn: 'Create Sales Task',
            riskTier: ActionRiskTier.Tier1WriteLow,
            previewParams: { title: 'Test Repix' },
            confirmationToken: 'tok-old',
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          },
        });
        return Promise.resolve();
      })
      .mockImplementationOnce((_base, _input, onEvent) => {
        onEvent({ event: 'run.started', data: { runId: 'run-2', sessionId: 'sess-skip' } });
        onEvent({
          event: 'run.completed',
          data: {
            runId: 'run-2',
            status: CopilotRunStatus.Completed,
            message: 'No transactions recorded today.',
          },
        });
        return Promise.resolve();
      });

    render(<CopilotEmbedPage />);

    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await userEvent.type(input, 'Create task Test Repix');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByRole('button', { name: 'Confirm & Run' })).toBeInTheDocument();

    await userEvent.type(input, 'What transactions happened today?');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('No transactions recorded today.')).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Confirm & Run' })).not.toBeInTheDocument();
  });

  it('supports inline enum quick-pick, +optional field chips, and clickable clarification choices', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_smart&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun)
      .mockImplementationOnce((_base, _input, onEvent) => {
        onEvent({ event: 'run.started', data: { runId: 'run-clarify', sessionId: 'sess-smart' } });
        onEvent({
          event: 'run.clarification',
          data: {
            runId: 'run-clarify',
            message: 'Which task type did you mean?',
            options: [
              { label: 'Sales Task', prompt: 'Create a sales task named Repix Test' },
              { label: 'Support Ticket', prompt: 'Create a support ticket named Repix Test' },
            ],
          },
        });
        return Promise.resolve();
      })
      .mockImplementationOnce((_base, _input, onEvent) => {
        onEvent({ event: 'run.started', data: { runId: 'run-prop', sessionId: 'sess-smart' } });
        onEvent({
          event: 'run.action_proposed',
          data: {
            executionId: 'exec-smart',
            actionSlug: 'create_sales_task',
            displayNameAr: 'إنشاء مهمة مبيعات جديدة',
            displayNameEn: 'Create Sales Task',
            riskTier: ActionRiskTier.Tier1WriteLow,
            previewParams: { title: 'Repix Test', type: 'general' },
            previewSchema: {
              type: 'object',
              required: ['title', 'type'],
              properties: {
                title: { type: 'string' },
                type: { type: 'string', enum: ['general', 'call', 'whatsapp'] },
                priority: { type: 'string', enum: ['low', 'normal', 'high', 'urgent'] },
                due_at: { type: 'string', description: 'ISO-8601 due date/time.' },
              },
            },
            confirmationToken: 'tok-smart',
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
          },
        });
        return Promise.resolve();
      });
    vi.mocked(copilotEmbedApi.confirmExecution).mockResolvedValue({
      event: 'run.completed',
      data: {
        runId: 'run-prop',
        status: CopilotRunStatus.Completed,
        actionSlug: 'create_sales_task',
        message: 'Task created.',
      },
    });

    render(<CopilotEmbedPage />);

    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await userEvent.type(input, 'Create something for Repix Test');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));

    // Clicking a clarification chip submits the chosen prompt immediately
    const salesChoice = await screen.findByRole('button', { name: 'Sales Task' });
    await userEvent.click(salesChoice);

    // Inline enum selector appears directly on the 1-click summary card (no Edit click needed!)
    const typeSelect = await screen.findByLabelText('Type');
    await userEvent.selectOptions(typeSelect, 'call');

    // Optional enum chip (+ Priority) adds Priority inline right inside the summary card
    await userEvent.click(screen.getByRole('button', { name: '+ Priority' }));
    const prioritySelect = await screen.findByLabelText('Priority');
    await userEvent.selectOptions(prioritySelect, 'urgent');

    await userEvent.click(screen.getByRole('button', { name: 'Confirm & Run' }));

    await waitFor(() => {
      expect(copilotEmbedApi.confirmExecution).toHaveBeenCalledWith(
        'https://api.repix.ai',
        'exec-smart',
        expect.objectContaining({
          editedParams: expect.objectContaining({
            title: 'Repix Test',
            type: 'call',
            priority: 'urgent',
          }),
        }),
      );
    });
  });

  it('inherits host/system theme in Auto mode and lets the user manually switch Light, Dark, and Auto', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_theme&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);

    render(<CopilotEmbedPage />);

    // Starts in Auto mode (light by default in jsdom)
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    const themeBtn = screen.getByRole('button', { name: /Theme: Auto/i });

    // Host sends REPIX_THEME_UPDATE -> dark; Auto mode follows immediately
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'REPIX_THEME_UPDATE', theme: 'dark' },
      }),
    );
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    // 1st click flips from auto-dark -> explicit light immediately
    await userEvent.click(themeBtn);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem('repix_copilot_theme_mode')).toBe('light');

    // 2nd click switches to explicit dark
    await userEvent.click(screen.getByRole('button', { name: /Theme: Light/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('repix_copilot_theme_mode')).toBe('dark');

    // 3rd click returns to Auto mode
    await userEvent.click(screen.getByRole('button', { name: /Theme: Dark/i }));
    expect(window.localStorage.getItem('repix_copilot_theme_mode')).toBe('auto');
  });

  it('displays a user-friendly Arabic error instead of raw HTTP status codes when the stream fails', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_err&apiBaseUrl=https://api.repix.ai&locale=ar',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockRejectedValueOnce(
      new Error('Copilot stream failed with HTTP 405'),
    );

    render(<CopilotEmbedPage />);
    const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
    await userEvent.type(input, 'اختبار');
    await userEvent.click(screen.getByRole('button', { name: 'إرسال' }));

    expect(await screen.findByText(/خدمة المساعد غير متاحة مؤقتاً/i)).toBeInTheDocument();
    expect(screen.queryByText(/HTTP 405/i)).not.toBeInTheDocument();
  });

  it('renders editable FormFillCard from run.form_fill_proposed SSE event and toggles page reading cleanly', async () => {
    window.history.replaceState(
      {},
      '',
      '/embed/copilot?publicKey=pk_live_fill&apiBaseUrl=https://api.repix.ai&locale=en',
    );
    vi.mocked(copilotEmbedApi.listPendingApprovals).mockResolvedValue([]);
    vi.mocked(streamCopilotRun).mockImplementation((_base, _input, onEvent) => {
      onEvent({ event: 'run.started', data: { runId: 'run-fill', sessionId: 'sess-fill' } });
      onEvent({
        event: 'run.form_fill_proposed',
        data: {
          proposalId: 'ff-1',
          summary: 'Ready to fill customer details.',
          fields: [
            { fieldKey: 'customer_name', label: 'Customer Name', value: 'Ahmed Hassan' },
            { fieldKey: 'city', label: 'City', value: 'Cairo' },
          ],
        },
      });
      return Promise.resolve();
    });

    const user = userEvent.setup();
    render(<CopilotEmbedPage />);

    const readToggle = screen.getByRole('button', { name: /Read current page: ON/i });
    expect(readToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(readToggle);
    expect(screen.getByRole('button', { name: /Read current page: OFF/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: /Read current page: OFF/i }));

    const input = screen.getByPlaceholderText(/Ask to perform a task/i);
    await user.type(input, 'Fill the open customer form');
    await user.click(screen.getByRole('button', { name: 'Send' }));

    expect(await screen.findByText('Preview Form Auto-Fill')).toBeInTheDocument();
    expect(
      screen.getByText('Fields will only be filled — you review and click Save yourself.'),
    ).toBeInTheDocument();

    const nameField = screen.getByLabelText('Customer Name');
    expect(nameField).toHaveValue('Ahmed Hassan');
    await user.clear(nameField);
    await user.type(nameField, 'Karim Mansour');
    expect(nameField).toHaveValue('Karim Mansour');
    expect(screen.getByRole('button', { name: 'Fill Form Now' })).toBeInTheDocument();
  });
});
