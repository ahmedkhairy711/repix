import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DependencyHealthStatus } from '@repix/contracts';
import { Redis } from 'ioredis';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { withTimeout } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';

const READINESS_CHECK_TIMEOUT_MS = 2_000;

export interface DependencyChecks {
  database: DependencyHealthStatus;
  redis: DependencyHealthStatus;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  async checkDependencies(): Promise<DependencyChecks> {
    const [database, redis] = await Promise.all([this.checkDatabase(), this.checkRedis()]);
    return { database, redis };
  }

  private async checkDatabase(): Promise<DependencyHealthStatus> {
    try {
      await withTimeout(
        this.prisma.$queryRaw`SELECT 1`,
        READINESS_CHECK_TIMEOUT_MS,
        'Database readiness check timed out',
      );
      return 'ok';
    } catch {
      this.logger.warn('Readiness check failed: database unavailable');
      return 'down';
    }
  }

  private async checkRedis(): Promise<DependencyHealthStatus> {
    const redisUrl = this.configService.get('REDIS_URL', { infer: true });
    const client = new Redis(redisUrl, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: READINESS_CHECK_TIMEOUT_MS,
      retryStrategy: () => null,
    });
    // Prevent unhandled error events if Redis refuses the probe connection.
    client.on('error', () => undefined);
    try {
      await withTimeout(client.connect(), READINESS_CHECK_TIMEOUT_MS, 'Redis connect timed out');
      const pong = await withTimeout(
        client.ping(),
        READINESS_CHECK_TIMEOUT_MS,
        'Redis ping timed out',
      );
      return pong === 'PONG' ? 'ok' : 'down';
    } catch {
      this.logger.warn('Readiness check failed: redis unavailable');
      return 'down';
    } finally {
      client.disconnect();
    }
  }
}
