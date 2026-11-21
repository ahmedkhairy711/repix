import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CopilotRunStatus, ExecutionMode } from '@repix/contracts';
import { vi } from 'vitest';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { ActionDefinitionsService } from '../action-catalog/action-definitions.service.js';
import { BrowserProxyTransport } from '../action-executor/browser-proxy.transport.js';
import { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import { AiExecutionService } from '../ai/ai-execution.service.js';
import { ApprovalsService } from '../policy-engine/approvals.service.js';
import { PolicyRulesService } from '../policy-engine/policy-rules.service.js';
import { CopilotIdentityService } from './copilot-identity.service.js';
import { CopilotOrchestratorService } from './copilot-orchestrator.service.js';

async function buildOrchestrator(params: {
  executionMode: ExecutionMode;
  findFirst: ReturnType<typeof vi.fn<() => Promise<unknown>>>;
}): Promise<CopilotOrchestratorService> {
  const verifyContext = vi.fn<() => Promise<unknown>>().mockResolvedValue({
    tenantId: 'tenant-1',
    system: { id: 'sys-1', executionMode: params.executionMode },
    targetSystem: {
      id: 'sys-1',
      baseUrl: 'https://crm.acme.com',
      allowedDomains: ['crm.acme.com'],
      executionMode: params.executionMode,
      identityEndpoint: null,
      serviceApiKey: null,
      signingSecret: null,
    },
    signingSecret: 'secret',
    actor: {
      externalUserId: 'emp_owner',
      email: 'emp@acme.com',
      roles: ['sales'],
      permissions: [],
      attributes: {},
    },
    actorName: 'Emp Owner',
  });

  const moduleRef = await Test.createTestingModule({
    providers: [
      CopilotOrchestratorService,
      { provide: PrismaService, useValue: { actionExecution: { findFirst: params.findFirst } } },
      { provide: CopilotIdentityService, useValue: { verifyContext } },
      { provide: ActionDefinitionsService, useValue: {} },
      { provide: PolicyRulesService, useValue: {} },
      { provide: ApprovalsService, useValue: {} },
      { provide: AiExecutionService, useValue: {} },
      { provide: SafeHttpTransport, useValue: {} },
      { provide: BrowserProxyTransport, useValue: {} },
    ],
  }).compile();

  return moduleRef.get(CopilotOrchestratorService);
}

describe('submitLocalFetchResult security invariants', () => {
  it('rejects local fetch submissions for non-browser_proxy systems', async () => {
    const findFirst = vi.fn<() => Promise<unknown>>();
    const orchestrator = await buildOrchestrator({
      executionMode: ExecutionMode.ServerActAs,
      findFirst,
    });

    await expect(
      orchestrator.submitLocalFetchResult('exec-1', {
        publicKey: 'pk_1',
        ok: true,
        httpStatus: 200,
        redactedData: null,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('enforces actor ownership when loading the execution record', async () => {
    const findFirst = vi.fn<() => Promise<unknown>>().mockResolvedValue(null);
    const orchestrator = await buildOrchestrator({
      executionMode: ExecutionMode.BrowserProxy,
      findFirst,
    });

    await expect(
      orchestrator.submitLocalFetchResult('exec-1', {
        publicKey: 'pk_1',
        ok: true,
        httpStatus: 200,
        redactedData: null,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'exec-1',
          tenantId: 'tenant-1',
          systemId: 'sys-1',
          requestedByExternalUserId: 'emp_owner',
        },
      }),
    );
  });

  it('rejects replayed submissions when execution is no longer AwaitingLocalFetch', async () => {
    const findFirst = vi.fn<() => Promise<unknown>>().mockResolvedValue({
      id: 'exec-1',
      status: CopilotRunStatus.Completed,
      action: { riskTier: 'tier_0_read', slug: 'list_tasks' },
      run: { sessionId: 'sess-1', messagesJson: [] },
    });
    const orchestrator = await buildOrchestrator({
      executionMode: ExecutionMode.BrowserProxy,
      findFirst,
    });

    await expect(
      orchestrator.submitLocalFetchResult('exec-1', {
        publicKey: 'pk_1',
        ok: true,
        httpStatus: 200,
        redactedData: null,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
