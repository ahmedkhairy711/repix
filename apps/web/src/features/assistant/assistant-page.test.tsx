import {
  CopilotRunStatus,
  ExecutionMode,
  ExternalSystemEnvironment,
  ExternalSystemStatus,
  LanguageCode,
  TenantRole,
} from '@repix/contracts';
import type { ExternalSystemDto, SessionStateDto } from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as authProvider from '@/features/auth/auth-provider';
import * as sseClient from '@/features/copilot-embed/copilot-sse-client';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { assistantApi } from './assistant-api';
import { AssistantPage } from './assistant-page';

function makeSession(): SessionStateDto {
  return {
    user: {
      id: 'user-1',
      email: 'ops@company.eg',
      fullName: 'Omar Ali',
      preferredLanguage: LanguageCode.English,
    },
    activeWorkspace: {
      id: 'ws-1',
      name: 'Alpha Corp',
      slug: 'alpha-corp',
      defaultLanguage: LanguageCode.English,
      timezone: 'Africa/Cairo',
      role: TenantRole.Agent,
    },
    workspaces: [],
  };
}

function makeSystem(overrides: Partial<ExternalSystemDto> = {}): ExternalSystemDto {
  return {
    id: 'sys-1',
    name: 'Alpha ERP',
    environment: ExternalSystemEnvironment.Production,
    executionMode: ExecutionMode.ServerActAs,
    baseUrl: 'https://erp.alpha.example',
    allowedDomains: ['erp.alpha.example'],
    identityEndpoint: null,
    handshakeEndpoint: '/api/repix/ping',
    publicKey: 'pk_live_alpha_1',
    hasServiceApiKey: true,
    hasJwtSigningSecret: true,
    hasSigningSecret: true,
    status: ExternalSystemStatus.Active,
    version: 1,
    createdAt: '2026-11-21T00:00:00.000Z',
    updatedAt: '2026-11-21T00:00:00.000Z',
    ...overrides,
  };
}

function renderAssistant() {
  vi.spyOn(authProvider, 'useAuth').mockReturnValue({
    status: 'authenticated',
    session: makeSession(),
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
      <MemoryRouter>
        <AssistantPage />
      </MemoryRouter>
    </LocaleProvider>,
  );
}

describe('AssistantPage (024-copilot-enterprise-deployment)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('bootstraps a Level 3 portal session and streams assistant answers without any browser script', async () => {
    const user = userEvent.setup();
    vi.spyOn(assistantApi, 'listSystems').mockResolvedValue([makeSystem()]);
    vi.spyOn(assistantApi, 'createPortalSession').mockResolvedValue({
      systemId: 'sys-1',
      systemName: 'Alpha ERP',
      publicKey: 'pk_live_alpha_1',
      executionMode: ExecutionMode.ServerActAs,
      portalReady: true,
      identityToken: 'signed-portal-jwt',
      requiresUserToken: false,
      expiresAt: '2026-11-21T12:20:00.000Z',
    });
    const streamSpy = vi
      .spyOn(sseClient, 'streamCopilotRun')
      .mockImplementation((_apiBaseUrl, _input, onEvent) => {
        onEvent({
          event: 'run.started',
          data: { runId: 'run-1', sessionId: 'sess-1' },
        });
        onEvent({
          event: 'run.completed',
          data: {
            runId: 'run-1',
            status: CopilotRunStatus.Completed,
            message: 'You have 3 open sales tasks today.',
          },
        });
        return Promise.resolve();
      });

    renderAssistant();

    const input = await screen.findByPlaceholderText(/Ask Repix Assistant/i);
    await user.type(input, 'List my tasks');
    await user.click(screen.getByRole('button', { name: /Send/i }));

    await waitFor(() => {
      expect(screen.getByText('You have 3 open sales tasks today.')).toBeInTheDocument();
    });
    expect(streamSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        publicKey: 'pk_live_alpha_1',
        identityToken: 'signed-portal-jwt',
        prompt: 'List my tasks',
      }),
      expect.any(Function),
    );
  });

  it('explains deployment options clearly when the selected system uses browser_proxy mode', async () => {
    vi.spyOn(assistantApi, 'listSystems').mockResolvedValue([
      makeSystem({ executionMode: ExecutionMode.BrowserProxy }),
    ]);
    vi.spyOn(assistantApi, 'createPortalSession').mockResolvedValue({
      systemId: 'sys-1',
      systemName: 'Alpha ERP',
      publicKey: 'pk_live_alpha_1',
      executionMode: ExecutionMode.BrowserProxy,
      portalReady: false,
      identityToken: null,
      requiresUserToken: false,
      expiresAt: null,
    });

    renderAssistant();

    expect(await screen.findByText(/runs inside your CRM browser/i)).toBeInTheDocument();
  });

  it('defaults to the built-in Workspace Knowledge Assistant when no CRM is connected and shows grounded citations', async () => {
    const user = userEvent.setup();
    vi.spyOn(assistantApi, 'listSystems').mockResolvedValue([]);
    const knowledgeSpy = vi.spyOn(assistantApi, 'sendKnowledgeChat').mockResolvedValue({
      reply: 'Our consultation fee is 300 EGP.',
      citations: [{ id: 'kb-1', title: 'Consultation Fee FAQ', type: 'faq' }],
      grounded: true,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
    });

    renderAssistant();

    const suggestion = await screen.findByRole('button', {
      name: /Summarize our approved services and prices/i,
    });
    await user.click(suggestion);

    await waitFor(() => {
      expect(screen.getByText('Our consultation fee is 300 EGP.')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Consultation Fee FAQ' })).toHaveAttribute(
      'href',
      '/app/knowledge',
    );
    expect(knowledgeSpy).toHaveBeenCalledWith(
      'ws-1',
      expect.objectContaining({
        message: 'Summarize our approved services and prices',
        locale: 'en',
      }),
    );
  });

  it('renders clickable screen redirect links when workspace knowledge is empty', async () => {
    const user = userEvent.setup();
    vi.spyOn(assistantApi, 'listSystems').mockResolvedValue([]);
    vi.spyOn(assistantApi, 'sendKnowledgeChat').mockResolvedValue({
      reply: 'Hello! Add knowledge to get started.',
      citations: [],
      actions: [
        { label: 'Open Knowledge Base', to: '/app/knowledge', variant: 'primary' },
        { label: 'Connect CRM', to: '/app/copilot', variant: 'outline' },
      ],
      grounded: false,
      provider: null,
      model: null,
    });

    renderAssistant();

    const input = await screen.findByPlaceholderText(/Ask Repix Assistant/i);
    await user.type(input, 'Good morning');
    await user.click(screen.getByRole('button', { name: /Send/i }));

    expect(await screen.findByRole('link', { name: /Open Knowledge Base/i })).toHaveAttribute(
      'href',
      '/app/knowledge',
    );
    expect(screen.getByRole('link', { name: /Connect CRM/i })).toHaveAttribute(
      'href',
      '/app/copilot',
    );
  });
});
