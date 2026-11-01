import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { queuePrefix, withTimeout } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';

export const WEBHOOK_EVENT_QUEUE = 'webhook-events';
export const PROCESS_EVENT_JOB = 'process-event';
export const SWEEP_JOB = 'sweep';
export const MAX_WEBHOOK_ATTEMPTS = 5;
const BACKOFF_BASE_MS = 2_000;
const RETAINED_FAILED_JOBS = 1_000;
const ENQUEUE_TIMEOUT_MS = 2_000;

@Injectable()
export class WebhookEventQueue implements OnModuleDestroy {
  private readonly logger = new Logger(WebhookEventQueue.name);
  private readonly client: Redis;
  private readonly queue: Queue;

  constructor(configService: ConfigService<Env, true>) {
    // Fail at once when disconnected: webhook responses must never wait on Redis.
    this.client = new Redis(configService.get('REDIS_URL', { infer: true }), {
      enableOfflineQueue: false,
      maxRetriesPerRequest: null,
    });
    this.client.on('error', (error: Error) => {
      this.logger.warn(`Webhook queue connection error: ${error.name}`);
    });
    this.queue = new Queue(WEBHOOK_EVENT_QUEUE, {
      connection: this.client,
      prefix: queuePrefix(configService.get('NODE_ENV', { infer: true })),
    });
    this.queue.on('error', (error) => {
      this.logger.warn(`Webhook queue error: ${error.name}`);
    });
  }

  /** Jobs sharing `dedupeKey` collapse while one exists. */
  async enqueue(eventId: string, dedupeKey: string): Promise<void> {
    const added = this.queue.add(
      PROCESS_EVENT_JOB,
      { eventId },
      {
        jobId: dedupeKey,
        attempts: MAX_WEBHOOK_ATTEMPTS,
        backoff: { type: 'exponential', delay: BACKOFF_BASE_MS },
        removeOnComplete: true,
        removeOnFail: { count: RETAINED_FAILED_JOBS },
      },
    );
    await withTimeout(added, ENQUEUE_TIMEOUT_MS, 'Timed out queueing a webhook event');
  }

  async onModuleDestroy(): Promise<void> {
    this.client.disconnect();
    await this.queue.close();
  }
}
