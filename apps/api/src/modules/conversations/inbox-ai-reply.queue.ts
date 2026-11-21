import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { queuePrefix, withTimeout } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';

export const INBOX_AI_REPLY_QUEUE = 'inbox-ai-reply';
export const PROCESS_INBOUND_AI_REPLY_JOB = 'process-inbound-ai-reply';
const MAX_AI_REPLY_ATTEMPTS = 2;
const BACKOFF_DELAY_MS = 2_000;
const ENQUEUE_TIMEOUT_MS = 2_000;
const RETAINED_FAILED_JOBS = 500;

export interface InboundAiReplyJobPayload {
  tenantId: string;
  conversationId: string;
  inboundMessageId: string;
}

@Injectable()
export class InboxAiReplyQueue implements OnModuleDestroy {
  private readonly logger = new Logger(InboxAiReplyQueue.name);
  private readonly client: Redis;
  private readonly queue: Queue;

  constructor(configService: ConfigService<Env, true>) {
    // Fail fast when Redis is disconnected so webhook ingestion never blocks.
    this.client = new Redis(configService.get('REDIS_URL', { infer: true }), {
      enableOfflineQueue: false,
      maxRetriesPerRequest: null,
    });
    this.client.on('error', (error: Error) => {
      this.logger.warn(`Inbox AI reply queue connection error: ${error.name}`);
    });
    this.queue = new Queue(INBOX_AI_REPLY_QUEUE, {
      connection: this.client,
      prefix: queuePrefix(configService.get('NODE_ENV', { infer: true })),
    });
    this.queue.on('error', (error) => {
      this.logger.warn(`Inbox AI reply queue error: ${error.name}`);
    });
  }

  /** Enqueues one deduplicated auto-reply job per inbound customer message. */
  async enqueue(payload: InboundAiReplyJobPayload): Promise<void> {
    await withTimeout(
      this.queue.add(PROCESS_INBOUND_AI_REPLY_JOB, payload, {
        jobId: `ai-reply-${payload.inboundMessageId}`,
        attempts: MAX_AI_REPLY_ATTEMPTS,
        backoff: { type: 'exponential', delay: BACKOFF_DELAY_MS },
        removeOnComplete: true,
        removeOnFail: { count: RETAINED_FAILED_JOBS },
      }),
      ENQUEUE_TIMEOUT_MS,
      'Timed out queueing inbox AI auto-reply job',
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.client.disconnect();
    await this.queue.close();
  }
}
