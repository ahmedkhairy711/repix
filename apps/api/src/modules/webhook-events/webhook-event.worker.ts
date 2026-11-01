import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import type { Job } from 'bullmq';
import { Redis } from 'ioredis';
import { queuePrefix } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';
import { PROCESS_EVENT_JOB, SWEEP_JOB, WEBHOOK_EVENT_QUEUE } from './webhook-event.queue.js';
import { WebhookEventsService } from './webhook-events.service.js';

const CONCURRENCY = 5;
const SWEEP_EVERY_MS = 60_000;

function eventIdOf(job: Job): string {
  const data: unknown = job.data;
  if (typeof data === 'object' && data !== null && 'eventId' in data) {
    const { eventId } = data;
    if (typeof eventId === 'string') {
      return eventId;
    }
  }
  throw new TypeError('Webhook job has no event ID');
}

@Injectable()
export class WebhookEventWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookEventWorker.name);
  private worker: Worker | null = null;
  private scheduler: Queue | null = null;
  private client: Redis | null = null;

  constructor(
    private readonly service: WebhookEventsService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const prefix = queuePrefix(this.configService.get('NODE_ENV', { infer: true }));
    const connection = new Redis(this.configService.get('REDIS_URL', { infer: true }), {
      maxRetriesPerRequest: null,
    });
    connection.on('error', (error: Error) => {
      this.logger.warn(`Webhook worker connection error: ${error.name}`);
    });
    this.client = connection;

    this.worker = new Worker(WEBHOOK_EVENT_QUEUE, (job) => this.run(job), {
      connection,
      prefix,
      concurrency: CONCURRENCY,
    });
    this.worker.on('error', (error) => {
      this.logger.warn(`Webhook worker error: ${error.name}`);
    });

    this.scheduler = new Queue(WEBHOOK_EVENT_QUEUE, { connection, prefix });
    this.scheduler.on('error', (error) => {
      this.logger.warn(`Webhook scheduler error: ${error.name}`);
    });
    // Not awaited: boot must not depend on Redis being up. This waits for a connection.
    this.scheduler
      .upsertJobScheduler(SWEEP_JOB, { every: SWEEP_EVERY_MS }, { name: SWEEP_JOB })
      .catch((error: unknown) => {
        this.logger.warn(`Could not schedule the webhook sweep: ${String(error)}`);
      });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.scheduler?.close();
    this.client?.disconnect();
  }

  private async run(job: Job): Promise<void> {
    if (job.name === SWEEP_JOB) {
      await this.service.sweep();
      return;
    }
    if (job.name === PROCESS_EVENT_JOB) {
      await this.service.processEvent(eventIdOf(job));
    }
  }
}
