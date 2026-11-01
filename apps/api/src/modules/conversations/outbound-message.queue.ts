import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { queuePrefix, withTimeout } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';

export const OUTBOUND_MESSAGE_QUEUE = 'outbound-messages';
export const SEND_MESSAGE_JOB = 'send-message';
export const OUTBOUND_SWEEP_JOB = 'sweep';
export const MAX_SEND_ATTEMPTS = 5;
const BACKOFF_BASE_MS = 2_000;
const ENQUEUE_TIMEOUT_MS = 2_000;
const RETAINED_FAILED_JOBS = 1_000;

@Injectable()
export class OutboundMessageQueue implements OnModuleDestroy {
  private readonly logger = new Logger(OutboundMessageQueue.name);
  private readonly client: Redis;
  private readonly queue: Queue;

  constructor(configService: ConfigService<Env, true>) {
    // Fail at once when disconnected, so a reply request never waits on Redis.
    this.client = new Redis(configService.get('REDIS_URL', { infer: true }), {
      enableOfflineQueue: false,
      maxRetriesPerRequest: null,
    });
    this.client.on('error', (error: Error) => {
      this.logger.warn(`Outbound queue connection error: ${error.name}`);
    });
    this.queue = new Queue(OUTBOUND_MESSAGE_QUEUE, {
      connection: this.client,
      prefix: queuePrefix(configService.get('NODE_ENV', { infer: true })),
    });
    this.queue.on('error', (error) => {
      this.logger.warn(`Outbound queue error: ${error.name}`);
    });
  }

  /** Jobs sharing `dedupeKey` collapse while one exists. */
  async enqueue(messageId: string, dedupeKey: string): Promise<void> {
    await withTimeout(
      this.queue.add(
        SEND_MESSAGE_JOB,
        { messageId },
        {
          jobId: dedupeKey,
          attempts: MAX_SEND_ATTEMPTS,
          backoff: { type: 'exponential', delay: BACKOFF_BASE_MS },
          removeOnComplete: true,
          removeOnFail: { count: RETAINED_FAILED_JOBS },
        },
      ),
      ENQUEUE_TIMEOUT_MS,
      'Timed out queueing an outbound message',
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.client.disconnect();
    await this.queue.close();
  }
}
