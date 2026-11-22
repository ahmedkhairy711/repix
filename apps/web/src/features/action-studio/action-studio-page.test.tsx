import {
  ActionDiscoveryOperation,
  ActionDiscoverySource,
  ActionHttpMethod,
  ActionRiskTier,
  ExecutionMode,
  ExternalSystemEnvironment,
  ExternalSystemStatus,
  PolicyRuleEffect,
  TenantRole,
  type ExternalSystemDto,
} from '@repix/contracts';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/lib/i18n/locale-provider';
import { ActionStudioPage } from './action-studio-page';
import { actionStudioApi } from './action-studio-api';

vi.mock('@/features/auth/auth-provider', () => ({
  useAuth: () => ({
    session: {
      user: { id: 'u-1', fullName: 'Ahmed Owner', email: 'owner@repix.ai', avatarUrl: null },
      activeWorkspace: {
        id: 'ws-1',
        name: 'Acme CRM',
        slug: 'acme',
        role: TenantRole.Owner,
        timezone: 'Africa/Cairo',
      },
      workspaces: [],
    },
  }),
}));

vi.mock('./action-studio-api', () => ({
  actionStudioApi: {
    listSystems: vi.fn<() => Promise<unknown>>(),
    createSystem: vi.fn<() => Promise<unknown>>(),
    updateSystem: vi.fn<() => Promise<unknown>>(),
    rotateSecrets: vi.fn<() => Promise<unknown>>(),
    testHandshake: vi.fn<() => Promise<unknown>>(),
    deleteSystem: vi.fn<() => Promise<unknown>>(),
    listActions: vi.fn<() => Promise<unknown>>(),
    createAction: vi.fn<() => Promise<unknown>>(),
    updateAction: vi.fn<() => Promise<unknown>>(),
    deleteAction: vi.fn<() => Promise<unknown>>(),
    importOpenApi: vi.fn<() => Promise<unknown>>(),
    previewDiscovery: vi.fn<() => Promise<unknown>>(),
    enrichDiscovery: vi.fn<() => Promise<unknown>>(),
    commitDiscovery: vi.fn<() => Promise<unknown>>(),
    bulkToggleActions: vi.fn<() => Promise<unknown>>(),
    getSystemAudit: vi.fn<() => Promise<unknown>>(),
    dryRunAction: vi.fn<() => Promise<unknown>>(),
    listPolicyRules: vi.fn<() => Promise<unknown>>(),
    createPolicyRule: vi.fn<() => Promise<unknown>>(),
    deletePolicyRule: vi.fn<() => Promise<unknown>>(),
    listApprovals: vi.fn<() => Promise<unknown>>(),
    decideApproval: vi.fn<() => Promise<unknown>>(),
  },
}));

describe('ActionStudioPage (018-embedded-copilot-widget)', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('lists connected systems, shows Laravel setup snippet, and renders system actions', async () => {
    vi.mocked(actionStudioApi.listSystems).mockResolvedValue([
      {
        id: 'sys-1',
        name: 'Laravel CRM Staging',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: 'https://crm.example.com',
        allowedDomains: ['crm.example.com'],
        identityEndpoint: null,
        handshakeEndpoint: null,
        publicKey: 'pk_live_laravel_123',
        hasServiceApiKey: false,
        hasJwtSigningSecret: false,
        hasSigningSecret: false,
        status: ExternalSystemStatus.Active,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(actionStudioApi.listApprovals).mockResolvedValue([]);
    vi.mocked(actionStudioApi.listActions).mockResolvedValue([
      {
        id: 'act-1',
        systemId: 'sys-1',
        slug: 'search_customers',
        displayNameAr: 'بحث عن عميل',
        displayNameEn: 'Search Customers',
        description: 'Search CRM customers',
        httpMethod: ActionHttpMethod.Get,
        pathTemplate: '/api/customers',
        inputSchemaJson: { type: 'object', properties: {} },
        requestMappingJson: null,
        responseRootPath: 'data',
        errorMessagePath: null,
        serverBoundParamsJson: null,
        lookupBindingsJson: null,
        outputAllowlist: ['id', 'name'],
        riskTier: ActionRiskTier.Tier0Read,
        requiredRoles: [],
        requiredPermissions: [],
        isEnabled: true,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(actionStudioApi.listPolicyRules).mockResolvedValue([]);

    render(
      <LocaleProvider>
        <ActionStudioPage />
      </LocaleProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Laravel CRM Staging' })).toBeInTheDocument();
    expect(screen.getByText('pk_live_laravel_123')).toBeInTheDocument();

    // Dual-Persona Guide: Non-Technical 3-step accordion, Chrome Extension download link, & copy actions are present
    expect(
      screen.getByRole('link', {
        name: /Download Extension \(\.zip\)|تحميل إضافة Chrome \(\.zip\)/i,
      }),
    ).toHaveAttribute('href', '/downloads/repix-chrome-extension.zip');
    expect(
      screen.getByRole('button', {
        name: /Copy Ready Message for Your Developer|نسخ رسالة جاهزة لإرسالها للمطور/i,
      }),
    ).toBeInTheDocument();

    // Persona switcher can filter between Non-Technical and Developer guides
    await userEvent.click(
      screen.getByRole('button', { name: /For Non-Technical Users|لغير التقنيين/i }),
    );
    expect(screen.queryByRole('tab', { name: 'Laravel' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /For Developers|للمطورين/i }));

    await userEvent.click(screen.getByRole('tab', { name: 'Laravel' }));
    expect(screen.getByText(/routes\/api\.php/i)).toBeInTheDocument();

    const actionsTab = screen.getByRole('tab', { name: /Actions & Policies|الأكشنز والسياسات/ });
    await userEvent.click(actionsTab);

    await waitFor(() => {
      expect(screen.getByText('/api/customers')).toBeInTheDocument();
    });

    vi.mocked(actionStudioApi.updateAction).mockResolvedValue({
      id: 'act-1',
      systemId: 'sys-1',
      slug: 'search_customers',
      displayNameAr: 'بحث عن عميل',
      displayNameEn: 'Search Customers',
      description: 'Search CRM customers',
      httpMethod: ActionHttpMethod.Get,
      pathTemplate: '/api/customers',
      inputSchemaJson: { type: 'object', properties: {} },
      requestMappingJson: null,
      responseRootPath: 'data',
      errorMessagePath: null,
      serverBoundParamsJson: null,
      lookupBindingsJson: null,
      outputAllowlist: ['id', 'name'],
      riskTier: ActionRiskTier.Tier0Read,
      requiredRoles: [],
      requiredPermissions: [],
      isEnabled: false,
      version: 2,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await userEvent.click(screen.getByRole('button', { name: /Disable|تعطيل/ }));
    await waitFor(() => {
      expect(actionStudioApi.updateAction).toHaveBeenCalledWith(
        'ws-1',
        'sys-1',
        'act-1',
        expect.objectContaining({ isEnabled: false, expectedVersion: 1 }),
      );
    });
  });

  it('runs Smart cURL Discovery preview, AI auto-enrich, and Safe Merge commit in Actions tab', async () => {
    vi.mocked(actionStudioApi.listSystems).mockResolvedValue([
      {
        id: 'sys-1',
        name: 'Amazon Marine CRM',
        environment: ExternalSystemEnvironment.Staging,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: 'https://crm.example.com',
        allowedDomains: ['crm.example.com'],
        identityEndpoint: null,
        handshakeEndpoint: null,
        publicKey: 'pk_live_marine_123',
        hasServiceApiKey: false,
        hasJwtSigningSecret: false,
        hasSigningSecret: false,
        status: ExternalSystemStatus.Active,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(actionStudioApi.listApprovals).mockResolvedValue([]);
    vi.mocked(actionStudioApi.listActions).mockResolvedValue([]);
    vi.mocked(actionStudioApi.previewDiscovery).mockResolvedValue({
      detectedFormat: 'curl',
      resolvedSpecUrl: null,
      totalParsed: 1,
      noisyCount: 0,
      sanitizedHeadersCount: 1,
      drafts: [
        {
          slug: 'get_api_vessels_vessel_id',
          displayNameAr: 'GET vessels by vessel id',
          displayNameEn: 'GET vessels by vessel id',
          description: 'GET /api/vessels/{vessel_id}',
          httpMethod: ActionHttpMethod.Get,
          pathTemplate: '/api/vessels/{vessel_id}',
          inputSchemaJson: {
            type: 'object',
            properties: { vessel_id: { type: 'string' } },
            required: ['vessel_id'],
          },
          requestMappingJson: [{ field: 'vessel_id', location: 'path' }],
          riskTier: ActionRiskTier.Tier0Read,
          operation: ActionDiscoveryOperation.New,
          isNoisy: false,
          noiseReason: null,
          sanitizedHeadersCount: 1,
        },
      ],
    });
    vi.mocked(actionStudioApi.enrichDiscovery).mockResolvedValue({
      enrichedCount: 1,
      items: [
        {
          slug: 'get_api_vessels_vessel_id',
          displayNameAr: 'عرض بيانات السفينة',
          displayNameEn: 'Get Vessel Details',
          description: 'Retrieves vessel specifications by vessel_id',
        },
      ],
    });
    vi.mocked(actionStudioApi.commitDiscovery).mockResolvedValue({
      createdCount: 1,
      updatedCount: 0,
      actions: [],
    });

    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <ActionStudioPage />
      </LocaleProvider>,
    );

    const actionsTab = await screen.findByRole('tab', {
      name: /Actions & Policies|الأكشنز والسياسات/,
    });
    await user.click(actionsTab);

    const curlInput = await screen.findByPlaceholderText(/curl 'https:\/\/api\.mycrm\.com/i);
    await user.type(curlInput, "curl 'https://crm.example.com/api/vessels/12'");
    await user.click(
      screen.getByRole('button', { name: /Analyze & Preview Actions|تحليل ومعاينة الأدوات/i }),
    );

    await waitFor(() => {
      expect(actionStudioApi.previewDiscovery).toHaveBeenCalledWith(
        'ws-1',
        'sys-1',
        expect.objectContaining({ source: ActionDiscoverySource.Curl }),
      );
    });

    await user.click(
      await screen.findByRole('button', {
        name: /AI Auto-Enrich Names|تسمية ووصف ذكي بالعربي/i,
      }),
    );

    expect(await screen.findByText(/عرض بيانات السفينة|Get Vessel Details/)).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /Import Selected \(1\)|استيراد المحدد \(1\)/i }),
    );

    await waitFor(() => {
      expect(actionStudioApi.commitDiscovery).toHaveBeenCalledWith(
        'ws-1',
        'sys-1',
        expect.objectContaining({
          actions: [
            expect.objectContaining({
              slug: 'get_api_vessels_vessel_id',
              displayNameAr: 'عرض بيانات السفينة',
              displayNameEn: 'Get Vessel Details',
            }),
          ],
        }),
      );
    });
  });

  it('shows shimmer skeleton while loading and validates system registration inline', async () => {
    const deferred: { resolve?: (value: ExternalSystemDto[]) => void } = {};
    vi.mocked(actionStudioApi.listSystems).mockReturnValue(
      new Promise<ExternalSystemDto[]>((resolve) => {
        deferred.resolve = resolve;
      }),
    );
    vi.mocked(actionStudioApi.listApprovals).mockResolvedValue([]);

    const { container } = render(
      <LocaleProvider>
        <ActionStudioPage />
      </LocaleProvider>,
    );

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(container.querySelectorAll('.repix-skeleton').length).toBeGreaterThan(6);

    deferred.resolve?.([]);
    const user = userEvent.setup();

    const submitBtn = await screen.findByRole('button', {
      name: /Connect system|ربط النظام/i,
    });
    await user.click(submitBtn);

    expect(actionStudioApi.createSystem).not.toHaveBeenCalled();
    expect(screen.getAllByRole('alert').length).toBeGreaterThanOrEqual(2);
  });

  it('shows visual safety guide, supports 1-click policy rule templates, and renders audit charts', async () => {
    vi.mocked(actionStudioApi.listSystems).mockResolvedValue([
      {
        id: 'sys-1',
        name: 'Sales CRM',
        environment: ExternalSystemEnvironment.Production,
        executionMode: ExecutionMode.BrowserProxy,
        baseUrl: 'https://crm.example.com',
        allowedDomains: ['crm.example.com'],
        identityEndpoint: null,
        handshakeEndpoint: null,
        publicKey: 'pk_live_sales_1',
        hasServiceApiKey: false,
        hasJwtSigningSecret: false,
        hasSigningSecret: false,
        status: ExternalSystemStatus.Active,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(actionStudioApi.listApprovals).mockResolvedValue([]);
    vi.mocked(actionStudioApi.listActions).mockResolvedValue([
      {
        id: 'act-1',
        systemId: 'sys-1',
        slug: 'apply_discount',
        displayNameAr: 'تطبيق خصم',
        displayNameEn: 'Apply Discount',
        description: 'Applies a discount to a quote',
        httpMethod: ActionHttpMethod.Post,
        pathTemplate: '/api/quotes/discount',
        inputSchemaJson: {
          type: 'object',
          properties: { discount_pct: { type: 'number' } },
        },
        requestMappingJson: null,
        responseRootPath: null,
        errorMessagePath: null,
        serverBoundParamsJson: null,
        lookupBindingsJson: null,
        outputAllowlist: ['id', 'status'],
        riskTier: ActionRiskTier.Tier1WriteLow,
        requiredRoles: [],
        requiredPermissions: [],
        isEnabled: false,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(actionStudioApi.listPolicyRules).mockResolvedValue([]);
    vi.mocked(actionStudioApi.createPolicyRule).mockResolvedValue({
      id: 'rule-1',
      actionId: 'act-1',
      name: 'Sales Manager Approval for Discount > 10%',
      conditions: [],
      effect: PolicyRuleEffect.RequireApproval,
      approverRoles: ['sales_manager'],
      priority: 1,
      isEnabled: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    vi.mocked(actionStudioApi.getSystemAudit).mockResolvedValue({
      totalExecutions: 10,
      completedCount: 8,
      failedCount: 2,
      awaitingApprovalCount: 0,
      avgDurationMs: 240,
      topActions: [
        {
          actionSlug: 'apply_discount',
          displayNameAr: 'تطبيق خصم',
          displayNameEn: 'Apply Discount',
          count: 10,
        },
      ],
      recentExecutions: [],
    });

    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <ActionStudioPage />
      </LocaleProvider>,
    );

    // Visual safety guide auto-expands when no action is enabled yet
    expect(
      await screen.findByText(
        /How Repix Copilot Works Safely|كيف يعمل المساعد الذكي داخل نظامك بأمان/i,
      ),
    ).toBeInTheDocument();

    // Open Actions tab -> Policies inspector -> apply 1-click discount template
    await user.click(screen.getByRole('tab', { name: /Actions & Policies|الأكشنز والسياسات/i }));
    await user.click(
      await screen.findByRole('tab', { name: /Approval Policies|سياسات الموافقة/i }),
    );
    await user.click(
      await screen.findByRole('button', {
        name: /Manager approval on large discounts|موافقة المدير على الخصم الكبير/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: /Add Rule|إضافة قاعدة/i }));

    await waitFor(() => {
      expect(actionStudioApi.createPolicyRule).toHaveBeenCalledWith(
        'ws-1',
        'act-1',
        expect.objectContaining({
          approverRoles: ['sales_manager'],
        }),
      );
    });

    // Open Audit tab and verify visual charts render 80% success ratio
    await user.click(screen.getByRole('tab', { name: /Activity & Audit|سجل النشاط/i }));
    expect(await screen.findByText('80%')).toBeInTheDocument();
  });
});
