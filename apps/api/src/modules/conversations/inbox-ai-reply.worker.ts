import { Injectable, Logger } from '@nestjs/common';
import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker } from 'bullmq';
import type { Job } from 'bullmq';
import { Redis } from 'ioredis';
import { queuePrefix } from '../../common/queue/queue.util.js';
import type { Env } from '../../config/env.validation.js';
import { InboxAiAutoReplyService } from './inbox-ai-auto-reply.service.js';
import {
  INBOX_AI_REPLY_QUEUE,
  PROCESS_INBOUND_AI_REPLY_JOB,
  type InboundAiReplyJobPayload,
} from './inbox-ai-reply.queue.js';

const CONCURRENCY = 3;

function parseJobPayload(job: Job): InboundAiReplyJobPayload {
  const data: unknown = job.data;
  if (
    typeof data === 'object' &&
    data !== null &&
    'tenantId' in data &&
    'conversationId' in data &&
    'inboundMessageId' in data &&
    typeof data.tenantId === 'string' &&
    typeof data.conversationId === 'string' &&
    typeof data.inboundMessageId === 'string'
  ) {
    return {
      tenantId: data.tenantId,
      conversationId: data.conversationId,
      inboundMessageId: data.inboundMessageId,
    };
  }
  throw new TypeError('Invalid inbox AI auto-reply job payload');
}

@Injectable()
export class InboxAiReplyWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InboxAiReplyWorker.name);
  private worker: Worker | null = null;
  private client: Redis | null = null;

  constructor(
    private readonly autoReply: InboxAiAutoReplyService,
    private readonly configService: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const prefix = queuePrefix(this.configService.get('NODE_ENV', { infer: true }));
    const connection = new Redis(this.configService.get('REDIS_URL', { infer: true }), {
      maxRetriesPerRequest: null,
    });
    connection.on('error', (error: Error) => {
      this.logger.warn(`Inbox AI reply worker connection error: ${error.name}`);
    });
    this.client = connection;

    this.worker = new Worker(INBOX_AI_REPLY_QUEUE, (job) => this.run(job), {
      connection,
      prefix,
      concurrency: CONCURRENCY,
    });
    this.worker.on('error', (error) => {
      this.logger.warn(`Inbox AI reply worker error: ${error.name}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
    this.client?.disconnect();
  }

  private async run(job: Job): Promise<void> {
    if (job.name !== PROCESS_INBOUND_AI_REPLY_JOB) {
      return;
    }
    const { tenantId, conversationId, inboundMessageId } = parseJobPayload(job);
    await this.autoReply.processInboundMessage(tenantId, conversationId, inboundMessageId);
  }
}
