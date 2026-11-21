import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';
import type { DependencyChecks } from './health.service.js';

describe('HealthController', () => {
  let controller: HealthController;
  let checkDependencies: ReturnType<typeof vi.fn<() => Promise<DependencyChecks>>>;

  beforeEach(async () => {
    checkDependencies = vi
      .fn<() => Promise<DependencyChecks>>()
      .mockResolvedValue({ database: 'ok', redis: 'ok' });

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: { checkDependencies },
        },
      ],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  it('reports ok liveness status', () => {
    const result = controller.check();
    expect(result.status).toBe('ok');
    expect(result.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('reports ok readiness when database and redis are reachable', async () => {
    const result = await controller.ready();
    expect(result).toMatchObject({
      status: 'ok',
      checks: { database: 'ok', redis: 'ok' },
    });
  });

  it('throws 503 ServiceUnavailableException when a dependency is down', async () => {
    checkDependencies.mockResolvedValue({ database: 'ok', redis: 'down' });
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
