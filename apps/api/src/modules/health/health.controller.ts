import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import type { HealthResponse, ReadinessResponse } from '@repix/contracts';
import { HealthService } from './health.service.js';

const startedAt = Date.now();

/**
 * Liveness (`/health`) and readiness (`/health/ready`) probes used by Docker,
 * CI smoke tests, and production load balancers.
 */
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  check(): HealthResponse {
    return {
      status: 'ok',
      version: process.env.npm_package_version ?? '0.0.0',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    };
  }

  @Get('ready')
  async ready(): Promise<ReadinessResponse> {
    const checks = await this.healthService.checkDependencies();
    const version = process.env.npm_package_version ?? '0.0.0';
    const uptimeSeconds = Math.floor((Date.now() - startedAt) / 1000);
    const isHealthy = checks.database === 'ok' && checks.redis === 'ok';

    if (!isHealthy) {
      throw new ServiceUnavailableException({
        code: 'SERVICE_NOT_READY',
        message: 'One or more required dependencies are unavailable.',
        details: {
          database: [checks.database],
          redis: [checks.redis],
        },
      });
    }

    return {
      status: 'ok',
      version,
      uptimeSeconds,
      checks,
    };
  }
}
