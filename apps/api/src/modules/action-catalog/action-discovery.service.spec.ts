import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ActionDiscoveryOperation,
  ActionDiscoverySource,
  ActionHttpMethod,
  ActionRiskTier,
  AiConfigMode,
  AiProviderId,
} from '@repix/contracts';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import { AuditService } from '../audit/audit.service.js';
import { ActionDiscoveryService } from './action-discovery.service.js';

interface MutationCallArg {
  data: Record<string, unknown>;
}

async function createDiscoveryHarness(existingRows: Array<Record<string, unknown>> = []) {
  const updateFn = vi.fn<(arg: MutationCallArg) => Promise<Record<string, unknown>>>(({ data }) =>
    Promise.resolve({
      id: 'act-existing',
      tenantId: 't-1',
      systemId: 'sys-1',
      slug: 'get_api_customers_customer_id',
      displayNameAr: 'اسم مخصص محفوظ',
      displayNameEn: 'Custom Preserved Label',
      description: 'Custom preserved description',
      httpMethod: data.httpMethod,
      pathTemplate: data.pathTemplate,
      inputSchemaJson: data.inputSchemaJson,
      requestMappingJson: data.requestMappingJson,
      responseRootPath: 'data',
      errorMessagePath: null,
      serverBoundParamsJson: null,
      lookupBindingsJson: null,
      outputAllowlist: ['id', 'name'],
      riskTier: ActionRiskTier.Tier0Read,
      requiredRoles: ['sales'],
      requiredPermissions: [],
      isEnabled: true,
      version: 4,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );

  const createFn = vi.fn<(arg: MutationCallArg) => Promise<Record<string, unknown>>>(({ data }) =>
    Promise.resolve({
      id: 'act-new',
      ...data,
      responseRootPath: null,
      errorMessagePath: null,
      serverBoundParamsJson: null,
      lookupBindingsJson: null,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  );

  const txClient = {
    externalSystem: {
      findFirst: vi.fn<() => Promise<{ id: string }>>().mockResolvedValue({ id: 'sys-1' }),
    },
    actionDefinition: {
      findMany: vi
        .fn<() => Promise<Array<Record<string, unknown>>>>()
        .mockResolvedValue(existingRows),
      create: createFn,
      update: updateFn,
    },
  };

  const prismaMock = {
    ...txClient,
    $transaction: vi.fn<(fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>>((fn) =>
      fn(txClient),
    ),
  };

  const generateFn = vi.fn<() => Promise<unknown>>().mockResolvedValue({
    text: '```json\n[{"slug":"get_api_customers_customer_id","displayNameAr":"عرض بيانات العميل","displayNameEn":"Get Customer Details","description":"Retrieves a single CRM customer profile by customer_id."}]\n```',
    toolCalls: [],
    finishReason: 'stop',
    usage: { promptTokens: 50, completionTokens: 40, totalTokens: 90, estimatedCostMicroUsd: 0 },
    provider: AiProviderId.OpenAiCompatible,
    model: 'openai/gpt-oss-120b',
    mode: AiConfigMode.Managed,
    latencyMs: 120,
  });

  const moduleRef = await Test.createTestingModule({
    providers: [
      ActionDiscoveryService,
      { provide: PrismaService, useValue: prismaMock },
      {
        provide: AuditService,
        useValue: { record: vi.fn<() => Promise<void>>().mockResolvedValue(undefined) },
      },
      { provide: AiExecutionService, useValue: { generate: generateFn } },
      {
        provide: ConfigService,
        useValue: {
          get: vi.fn<(key: string) => unknown>((key) => (key === 'NODE_ENV' ? 'test' : false)),
        },
      },
    ],
  }).compile();

  return {
    service: moduleRef.get(ActionDiscoveryService),
    createFn,
    updateFn,
    generateFn,
  };
}

describe('ActionDiscoveryService', () => {
  it('previews cURL with update/new stamp and enriches Arabic/English metadata via AI', async () => {
    const { service } = await createDiscoveryHarness([{ slug: 'get_api_customers_customer_id' }]);

    const preview = await service.preview('t-1', 'sys-1', {
      source: ActionDiscoverySource.Curl,
      content: `curl -H 'Authorization: Bearer topsecret' 'https://crm.example.com/api/customers/77?expand=notes'`,
    });

    expect(preview.detectedFormat).toBe('curl');
    expect(preview.sanitizedHeadersCount).toBe(1);
    expect(preview.drafts[0]?.operation).toBe(ActionDiscoveryOperation.Update);
    expect(preview.drafts[0]?.pathTemplate).toBe('/api/customers/{customer_id}');

    const enriched = await service.enrichDrafts('t-1', 'sys-1', 'u-1', {
      actions: [
        {
          slug: 'get_api_customers_customer_id',
          httpMethod: ActionHttpMethod.Get,
          pathTemplate: '/api/customers/{customer_id}',
          description: 'GET /api/customers/{customer_id}',
          inputSchemaJson: { type: 'object', properties: { customer_id: { type: 'string' } } },
        },
      ],
    });

    expect(enriched.enrichedCount).toBe(1);
    expect(enriched.items[0]?.displayNameAr).toBe('عرض بيانات العميل');
    expect(enriched.items[0]?.displayNameEn).toBe('Get Customer Details');
  });

  it('performs Safe Merge on commit: updates schema only on existing slugs while creating new actions disabled', async () => {
    const { service, createFn, updateFn } = await createDiscoveryHarness([
      {
        id: 'act-existing',
        slug: 'get_api_customers_customer_id',
        version: 3,
      },
    ]);

    const result = await service.commit('t-1', 'sys-1', 'u-1', {
      actions: [
        {
          slug: 'get_api_customers_customer_id',
          displayNameAr: 'Should NOT overwrite custom label',
          displayNameEn: 'Should NOT overwrite',
          description: 'Should NOT overwrite',
          httpMethod: ActionHttpMethod.Get,
          pathTemplate: '/api/customers/{customer_id}',
          inputSchemaJson: {
            type: 'object',
            properties: { customer_id: { type: 'string' }, expand: { type: 'string' } },
          },
          requestMappingJson: [
            { field: 'customer_id', location: 'path' },
            { field: 'expand', location: 'query' },
          ],
          riskTier: ActionRiskTier.Tier0Read,
        },
        {
          slug: 'post_api_orders',
          displayNameAr: 'إنشاء طلب جديد',
          displayNameEn: 'Create Order',
          description: 'Creates a new CRM order',
          httpMethod: ActionHttpMethod.Post,
          pathTemplate: '/api/orders',
          inputSchemaJson: { type: 'object', properties: { amount: { type: 'number' } } },
          requestMappingJson: [{ field: 'amount', location: 'body' }],
          riskTier: ActionRiskTier.Tier1WriteLow,
        },
      ],
    });

    expect(result.updatedCount).toBe(1);
    expect(result.createdCount).toBe(1);

    const updateData = updateFn.mock.calls[0]?.[0]?.data;
    expect(updateData).toBeDefined();
    expect(updateData).not.toHaveProperty('displayNameAr');
    expect(updateData).not.toHaveProperty('outputAllowlist');
    expect(updateData).not.toHaveProperty('isEnabled');

    const createData = createFn.mock.calls[0]?.[0]?.data;
    expect(createData?.isEnabled).toBe(false);
  });
});
