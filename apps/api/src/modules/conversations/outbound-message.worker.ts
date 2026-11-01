import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import type { Job } from 'bullmq';
import { Redis } from 'ioredis';
import { queuePrefix } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';
import {
  OUTBOUND_MESSAGE_QUEUE,
  OUTBOUND_SWEEP_JOB,
  SEND_MESSAGE_JOB,
} from './outbound-message.queue.js';
import { OutboundMessagesService } from './outbound-messages.service.js';

const CONCURRENCY = 5;
const SWEEP_EVERY_MS = 60_000;

function messageIdOf(job: Job): string {
  const data: unknown = job.data;
  if (typeof data === 'object' && data !== null && 'messageId' in data) {
    const { messageId } = data;
    if (typeof messageId === 'string') {
      return messageId;
    }
  }
  throw new TypeError('Outbound job has no message ID');
}

@Injectable()
export class OutboundMessageWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboundMessageWorker.name);
  private worker: Worker | null = null;
  private scheduler: Queue | null = null;
  private client: Redis | null = null;

  constructor(
    private readonly service: OutboundMessagesService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const prefix = queuePrefix(this.configService.get('NODE_ENV', { infer: true }));
    const connection = new Redis(this.configService.get('REDIS_URL', { infer: true }), {
      maxRetriesPerRequest: null,
    });
    connection.on('error', (error: Error) => {
      this.logger.warn(`Outbound worker connection error: ${error.name}`);
    });
    this.client = connection;

    this.worker = new Worker(OUTBOUND_MESSAGE_QUEUE, (job) => this.run(job), {
      connection,
      prefix,
      concurrency: CONCURRENCY,
    });
    this.worker.on('error', (error) => {
      this.logger.warn(`Outbound worker error: ${error.name}`);
    });

    this.scheduler = new Queue(OUTBOUND_MESSAGE_QUEUE, { connection, prefix });
    this.scheduler.on('error', (error) => {
      this.logger.warn(`Outbound scheduler error: ${error.name}`);
    });
    // Not awaited: boot must not depend on Redis being up.
    this.scheduler
      .upsertJobScheduler(
        OUTBOUND_SWEEP_JOB,
        { every: SWEEP_EVERY_MS },
        { name: OUTBOUND_SWEEP_JOB },
      )
      .catch((error: unknown) => {
        this.logger.warn(`Could not schedule the outbound sweep: ${String(error)}`);
      });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    await this.scheduler?.close();
    this.client?.disconnect();
  }

  private async run(job: Job): Promise<void> {
    if (job.name === OUTBOUND_SWEEP_JOB) {
      await this.service.sweep();
      return;
    }
    if (job.name === SEND_MESSAGE_JOB) {
      await this.service.send(messageIdOf(job));
    }
  }
}
