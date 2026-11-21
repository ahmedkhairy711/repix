import { Test } from '@nestjs/testing';
import {
  ActionHttpMethod,
  ActionRiskTier,
  AiConfigMode,
  AiProviderId,
  ExecutionMode,
  PolicyOperator,
  PolicyRuleEffect,
  type ActionDefinitionDto,
  type CopilotSseEvent,
} from '@repix/contracts';
import { vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { ActionDefinitionsService } from '../action-catalog/action-definitions.service.js';
import { BrowserProxyTransport } from '../action-executor/browser-proxy.transport.js';
import { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import type { AiGenerateRequest } from '../ai/ai-provider.port.js';
import { KnowledgeSearchService } from '../knowledge/knowledge-search.service.js';
import { ApprovalsService } from '../policy-engine/approvals.service.js';
import { PolicyRulesService } from '../policy-engine/policy-rules.service.js';
import { CopilotIdentityService } from './copilot-identity.service.js';
import { CopilotOrchestratorService } from './copilot-orchestrator.service.js';

describe('CopilotOrchestratorService', () => {
  it('stops LLM loop on write proposal, injects server-bound branch_id, and escalates discount > 10% to Tier 2 approval', async () => {
    const createQuoteAction: ActionDefinitionDto = {
      id: 'act-quote',
      systemId: 'sys-1',
      slug: 'create_quote',
      displayNameAr: 'إنشاء عرض سعر',
      displayNameEn: 'Create Quote',
      description: 'Creates a quote',
      httpMethod: ActionHttpMethod.Post,
      pathTemplate: '/api/repix/quotes',
      inputSchemaJson: {
        type: 'object',
        properties: {
          customer_id: { type: 'string' },
          discount_pct: { type: 'number' },
          branch_id: { type: 'string' },
        },
        required: ['customer_id', 'branch_id'],
      },
      requestMappingJson: null,
      responseRootPath: '$.data',
      errorMessagePath: null,
      serverBoundParamsJson: [
        {
          paramName: 'branch_id',
          source: 'user.attributes',
          attributeKey: 'branch_id',
          targetLocation: 'body',
        },
      ],
      lookupBindingsJson: null,
      outputAllowlist: ['id', 'total'],
      riskTier: ActionRiskTier.Tier1WriteLow,
      requiredRoles: ['sales_agent'],
      requiredPermissions: ['quotes:create'],
      isEnabled: true,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const generateMock = vi.fn<(req: AiGenerateRequest) => Promise<unknown>>().mockResolvedValue({
      text: '',
      toolCalls: [
        {
          id: 'call-1',
          name: 'create_quote',
          arguments: { customer_id: '402', discount_pct: 15, branch_id: 'spoofed_branch' },
        },
      ],
      finishReason: 'tool_calls',
      usage: {
        promptTokens: 100,
        completionTokens: 30,
        totalTokens: 130,
        estimatedCostMicroUsd: 90,
      },
      provider: AiProviderId.Gemini,
      model: 'gemini-2.5-flash',
      mode: AiConfigMode.Managed,
      latencyMs: 120,
    });

    const createApprovalMock = vi.fn<() => Promise<unknown>>().mockResolvedValue({
      id: 'apr-77',
      systemId: 'sys-1',
      actionId: 'act-quote',
      actionSlug: 'create_quote',
      actionDisplayNameAr: 'إنشاء عرض سعر',
      actionDisplayNameEn: 'Create Quote',
      executionId: 'exec-1',
      requestedByExternalUserId: 'emp_482',
      requestedByName: 'Sara',
      requiredApproverRoles: ['sales_manager'],
      summaryText: 'Create Quote',
      redactedPayloadJson: { customer_id: '402', discount_pct: 15, branch_id: 'cairo_01' },
      status: 'pending',
      decidedByExternalUserId: null,
      decidedByWorkspaceUserId: null,
      decisionReason: null,
      decidedAt: null,
      expiresAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    });

    const safeExecuteMock = vi.fn<() => Promise<unknown>>();

    const prismaMock = {
      copilotSession: {
        findFirst: vi.fn<() => Promise<null>>().mockResolvedValue(null),
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'sess-1' }),
      },
      copilotRun: {
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'run-1' }),
        update: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      actionExecution: {
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotOrchestratorService,
        BrowserProxyTransport,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: CopilotIdentityService,
          useValue: {
            verifyContext: vi.fn<() => Promise<unknown>>().mockResolvedValue({
              tenantId: 'tenant-1',
              system: { id: 'sys-1', executionMode: ExecutionMode.ServerActAs },
              targetSystem: {
                id: 'sys-1',
                baseUrl: 'https://crm.acme.com',
                allowedDomains: ['crm.acme.com'],
                executionMode: ExecutionMode.ServerActAs,
                identityEndpoint: null,
                serviceApiKey: 'svc-1',
                signingSecret: 'hmac-1',
              },
              signingSecret: 'hmac-1',
              actor: {
                externalUserId: 'emp_482',
                roles: ['sales_agent'],
                permissions: ['quotes:create'],
                attributes: { branch_id: 'cairo_01' },
              },
              actorName: 'Sara',
            }),
          },
        },
        {
          provide: ActionDefinitionsService,
          useValue: {
            listEnabledForRuntime: vi
              .fn<() => Promise<ActionDefinitionDto[]>>()
              .mockResolvedValue([createQuoteAction]),
          },
        },
        {
          provide: PolicyRulesService,
          useValue: {
            listForAction: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([
              {
                id: 'rule-1',
                actionId: 'act-quote',
                name: 'High discount escalation',
                conditions: [
                  { field: 'input.discount_pct', operator: PolicyOperator.Gt, value: 10 },
                ],
                effect: PolicyRuleEffect.RequireApproval,
                approverRoles: ['sales_manager'],
                priority: 10,
                isEnabled: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
            ]),
          },
        },
        { provide: ApprovalsService, useValue: { createRequest: createApprovalMock } },
        { provide: AiExecutionService, useValue: { generate: generateMock } },
        { provide: SafeHttpTransport, useValue: { execute: safeExecuteMock } },
      ],
    }).compile();

    const orchestrator = moduleRef.get(CopilotOrchestratorService);
    const events: CopilotSseEvent[] = [];
    for await (const ev of orchestrator.streamRun({
      publicKey: 'pk_stg_123',
      prompt: 'اعمل عرض سعر للعميل 402 بخصم 15%',
      identityToken: 'signed-jwt',
      locale: 'ar',
    })) {
      events.push(ev);
    }

    // Never executed write directly!
    expect(safeExecuteMock).not.toHaveBeenCalled();
    // Server-bound branch_id stripped from schema sent to LLM!
    const passedTools = generateMock.mock.calls[0]?.[0]?.tools;
    const firstProps = passedTools?.[0]?.inputSchema.properties;
    expect(firstProps).toBeDefined();
    expect(firstProps).not.toHaveProperty('branch_id');
    // Escalated to Tier 2 with real server-bound branch_id!
    expect(createApprovalMock).toHaveBeenCalledWith(
      expect.objectContaining({
        requiredApproverRoles: ['sales_manager'],
        redactedPayload: expect.objectContaining({ branch_id: 'cairo_01', discount_pct: 15 }),
      }),
    );
    expect(events.map((e) => e.event)).toEqual(['run.started', 'run.approval_pending']);
  });

  it('executes built-in repix_search_knowledge tool against approved tenant Knowledge Base entries', async () => {
    const generateMock = vi
      .fn<(req: AiGenerateRequest) => Promise<unknown>>()
      .mockResolvedValueOnce({
        text: '',
        toolCalls: [
          {
            id: 'kb-call-1',
            name: 'repix_search_knowledge',
            arguments: { query: 'سياسة الاسترجاع' },
          },
        ],
        finishReason: 'tool_calls',
        usage: {
          promptTokens: 80,
          completionTokens: 20,
          totalTokens: 100,
          estimatedCostMicroUsd: 50,
        },
        provider: AiProviderId.Gemini,
        model: 'gemini-3.5-flash-lite',
        mode: AiConfigMode.Managed,
        latencyMs: 90,
      })
      .mockResolvedValueOnce({
        text: 'سياسة الاسترجاع المعتمدة تسمح بالاسترجاع خلال 14 يوماً.',
        toolCalls: [],
        finishReason: 'stop',
        usage: {
          promptTokens: 140,
          completionTokens: 30,
          totalTokens: 170,
          estimatedCostMicroUsd: 90,
        },
        provider: AiProviderId.Gemini,
        model: 'gemini-3.5-flash-lite',
        mode: AiConfigMode.Managed,
        latencyMs: 110,
      });

    const knowledgePreviewMock = vi.fn<() => Promise<unknown>>().mockResolvedValue({
      terms: ['الاسترجاع'],
      matches: [
        {
          entry: {
            id: 'kb-1',
            type: 'policy',
            title: 'سياسة الاسترجاع',
            body: 'الاسترجاع متاح خلال 14 يوماً مع الفاتورة.',
          },
          matchedTerms: ['الاسترجاع'],
        },
      ],
      closures: [],
    });

    const prismaMock = {
      tenant: {
        findUnique: vi.fn<() => Promise<unknown>>().mockResolvedValue({ timezone: 'Africa/Cairo' }),
      },
      copilotSession: {
        findFirst: vi.fn<() => Promise<null>>().mockResolvedValue(null),
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'sess-kb' }),
      },
      copilotRun: {
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'run-kb' }),
        update: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      actionExecution: {
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotOrchestratorService,
        BrowserProxyTransport,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: CopilotIdentityService,
          useValue: {
            verifyContext: vi.fn<() => Promise<unknown>>().mockResolvedValue({
              tenantId: 'tenant-kb',
              system: { id: 'sys-kb', executionMode: ExecutionMode.BrowserProxy },
              targetSystem: {
                id: 'sys-kb',
                baseUrl: 'https://crm.acme.com',
                allowedDomains: ['crm.acme.com'],
                executionMode: ExecutionMode.BrowserProxy,
                identityEndpoint: null,
                serviceApiKey: null,
                signingSecret: 'secret',
              },
              signingSecret: 'secret',
              actorName: 'Fayez',
              actor: {
                externalUserId: 'emp-3',
                roles: ['sales'],
                permissions: [],
                attributes: {},
              },
            }),
          },
        },
        {
          provide: ActionDefinitionsService,
          useValue: {
            listEnabledForRuntime: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
          },
        },
        {
          provide: PolicyRulesService,
          useValue: { listForAction: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]) },
        },
        { provide: ApprovalsService, useValue: { createRequest: vi.fn<() => Promise<unknown>>() } },
        { provide: AiExecutionService, useValue: { generate: generateMock } },
        { provide: SafeHttpTransport, useValue: { execute: vi.fn<() => Promise<unknown>>() } },
        { provide: KnowledgeSearchService, useValue: { preview: knowledgePreviewMock } },
      ],
    }).compile();

    const orchestrator = moduleRef.get(CopilotOrchestratorService);
    const events: CopilotSseEvent[] = [];
    for await (const ev of orchestrator.streamRun({
      publicKey: 'pk_stg_kb',
      prompt: 'ما هي سياسة الاسترجاع؟',
      locale: 'ar',
    })) {
      events.push(ev);
    }

    expect(knowledgePreviewMock).toHaveBeenCalledWith(
      'tenant-kb',
      expect.objectContaining({ timezone: 'Africa/Cairo' }),
      'سياسة الاسترجاع',
    );
    expect(events.map((e) => e.event)).toEqual([
      'run.started',
      'step.lookup',
      'step.lookup',
      'run.message_delta',
      'run.completed',
    ]);
  });

  it('supersedes unconfirmed Tier 1 runs and never passes consecutive user messages when user asks a new question', async () => {
    let capturedRequestMessages: Array<{ role: string; content: string }> = [];
    const generateMock = vi
      .fn<(req: AiGenerateRequest) => Promise<unknown>>()
      .mockImplementation((req) => {
        capturedRequestMessages = req.messages.map((m) => ({ role: m.role, content: m.content }));
        return Promise.resolve({
          text: 'لم تسجّل معاملات جديدة اليوم.',
          toolCalls: [],
          finishReason: 'stop',
          usage: {
            promptTokens: 90,
            completionTokens: 20,
            totalTokens: 110,
            estimatedCostMicroUsd: 50,
          },
          provider: AiProviderId.Gemini,
          model: 'gemini-2.5-flash',
          mode: AiConfigMode.Managed,
          latencyMs: 80,
        });
      });

    const prismaMock = {
      copilotSession: {
        findFirst: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'sess-existing' }),
        create: vi.fn<() => Promise<unknown>>(),
      },
      copilotRun: {
        findMany: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([{ id: 'run-old-pending' }]),
        updateMany: vi.fn<() => Promise<unknown>>().mockResolvedValue({ count: 1 }),
        findFirst: vi.fn<() => Promise<unknown>>().mockResolvedValue({
          status: 'cancelled',
          decisionSummary: 'Proposed Tier 1 action create_sales_task',
          // Simulates legacy run where only the user prompt was persisted without an assistant turn
          messagesJson: [
            { role: 'system', content: 'sys' },
            { role: 'user', content: 'انا محتاج اعمل مهمه جديده ب اسم اختبار Repix' },
          ],
        }),
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'run-new' }),
        update: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      actionExecution: {
        updateMany: vi.fn<() => Promise<unknown>>().mockResolvedValue({ count: 1 }),
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotOrchestratorService,
        BrowserProxyTransport,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: CopilotIdentityService,
          useValue: {
            verifyContext: vi.fn<() => Promise<unknown>>().mockResolvedValue({
              tenantId: 'tenant-1',
              system: { id: 'sys-1', executionMode: ExecutionMode.BrowserProxy },
              targetSystem: {
                id: 'sys-1',
                baseUrl: 'https://crm.acme.com',
                allowedDomains: ['crm.acme.com'],
                executionMode: ExecutionMode.BrowserProxy,
                identityEndpoint: null,
                serviceApiKey: null,
                signingSecret: 'secret',
              },
              signingSecret: 'secret',
              actorName: 'Ahmed',
              actor: {
                externalUserId: 'emp-1',
                roles: ['sales'],
                permissions: [],
                attributes: {},
              },
            }),
          },
        },
        {
          provide: ActionDefinitionsService,
          useValue: {
            listEnabledForRuntime: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
          },
        },
        {
          provide: PolicyRulesService,
          useValue: { listForAction: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]) },
        },
        { provide: ApprovalsService, useValue: { createRequest: vi.fn<() => Promise<unknown>>() } },
        { provide: AiExecutionService, useValue: { generate: generateMock } },
        { provide: SafeHttpTransport, useValue: { execute: vi.fn<() => Promise<unknown>>() } },
      ],
    }).compile();

    const orchestrator = moduleRef.get(CopilotOrchestratorService);
    const events: CopilotSseEvent[] = [];
    for await (const ev of orchestrator.streamRun({
      publicKey: 'pk_stg_123',
      sessionId: 'sess-existing',
      prompt: 'طيب عايز اعرف ايه المعاملات اللي حصلت النهرده',
      locale: 'ar',
    })) {
      events.push(ev);
    }

    // Old unconfirmed run & execution were cleanly superseded
    expect(prismaMock.actionExecution.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ runId: { in: ['run-old-pending'] } }),
        data: expect.objectContaining({ status: 'cancelled' }),
      }),
    );
    expect(prismaMock.copilotRun.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: { in: ['run-old-pending'] } }),
        data: { status: 'cancelled' },
      }),
    );

    // Messages passed to LLM have strict user -> assistant -> user alternation (never back-to-back user)
    expect(capturedRequestMessages.map((m) => m.role)).toEqual([
      'system',
      'user',
      'assistant',
      'user',
    ]);
    expect(capturedRequestMessages.at(-1)?.content).toBe(
      'طيب عايز اعرف ايه المعاملات اللي حصلت النهرده',
    );
    expect(events.map((e) => e.event)).toEqual([
      'run.started',
      'run.message_delta',
      'run.completed',
    ]);
  });

  it('emits interactive run.clarification with clickable options when repix_ask_user_choice is called', async () => {
    const generateMock = vi.fn<(req: AiGenerateRequest) => Promise<unknown>>().mockResolvedValue({
      text: '',
      toolCalls: [
        {
          id: 'choice-1',
          name: 'repix_ask_user_choice',
          arguments: {
            question: 'تقصد أي نوع مهمة؟',
            options: [
              { label: 'مهمة مبيعات', prompt: 'أنشئ مهمة مبيعات جديدة' },
              { label: 'تذكرة دعم فني', prompt: 'أنشئ تذكرة دعم فني جديدة' },
            ],
          },
        },
      ],
      finishReason: 'tool_calls',
      usage: {
        promptTokens: 70,
        completionTokens: 25,
        totalTokens: 95,
        estimatedCostMicroUsd: 40,
      },
      provider: AiProviderId.Gemini,
      model: 'gemini-2.5-flash',
      mode: AiConfigMode.Managed,
      latencyMs: 65,
    });

    const prismaMock = {
      copilotSession: {
        findFirst: vi.fn<() => Promise<null>>().mockResolvedValue(null),
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'sess-choice' }),
      },
      copilotRun: {
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({ id: 'run-choice' }),
        update: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
      actionExecution: {
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({}),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        CopilotOrchestratorService,
        BrowserProxyTransport,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: CopilotIdentityService,
          useValue: {
            verifyContext: vi.fn<() => Promise<unknown>>().mockResolvedValue({
              tenantId: 'tenant-1',
              system: { id: 'sys-1', executionMode: ExecutionMode.BrowserProxy },
              targetSystem: {
                id: 'sys-1',
                baseUrl: 'https://crm.acme.com',
                allowedDomains: ['crm.acme.com'],
                executionMode: ExecutionMode.BrowserProxy,
                identityEndpoint: null,
                serviceApiKey: null,
                signingSecret: 'secret',
              },
              signingSecret: 'secret',
              actorName: 'Ahmed',
              actor: {
                externalUserId: 'emp-1',
                roles: ['sales'],
                permissions: [],
                attributes: {},
              },
            }),
          },
        },
        {
          provide: ActionDefinitionsService,
          useValue: {
            listEnabledForRuntime: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
          },
        },
        {
          provide: PolicyRulesService,
          useValue: { listForAction: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]) },
        },
        { provide: ApprovalsService, useValue: { createRequest: vi.fn<() => Promise<unknown>>() } },
        { provide: AiExecutionService, useValue: { generate: generateMock } },
        { provide: SafeHttpTransport, useValue: { execute: vi.fn<() => Promise<unknown>>() } },
      ],
    }).compile();

    const orchestrator = moduleRef.get(CopilotOrchestratorService);
    const events: CopilotSseEvent[] = [];
    for await (const ev of orchestrator.streamRun({
      publicKey: 'pk_stg_123',
      prompt: 'اعمل مهمة لعميل أحمد',
      locale: 'ar',
    })) {
      events.push(ev);
    }

    expect(events).toEqual([
      { event: 'run.started', data: { runId: 'run-choice', sessionId: 'sess-choice' } },
      {
        event: 'run.clarification',
        data: {
          runId: 'run-choice',
          message: 'تقصد أي نوع مهمة؟',
          options: [
            { label: 'مهمة مبيعات', prompt: 'أنشئ مهمة مبيعات جديدة' },
            { label: 'تذكرة دعم فني', prompt: 'أنشئ تذكرة دعم فني جديدة' },
          ],
        },
      },
    ]);
    expect(prismaMock.copilotRun.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'needs_clarification' }),
      }),
    );
  });
});
