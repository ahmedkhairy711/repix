import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@repix/contracts';

const startedAt = Date.now();

/**
 * Liveness probe used by Docker/CI smoke tests and the hosting platform.
 * Readiness checks (database, Redis) are added with the foundation spec.
 */
@Controller({ path: 'health', version: '1' })
export class HealthController {
  @Get()
  check(): HealthResponse {
    return {
      status: 'ok',
      version: process.env.npm_package_version ?? '0.0.0',
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    };
  }
}
