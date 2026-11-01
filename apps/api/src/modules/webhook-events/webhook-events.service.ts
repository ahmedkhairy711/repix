import { createHash, randomUUID } from 'node:crypto';
import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AuthErrorCode, WebhookEventStatus } from '@repix/contracts';
import type { ChannelProviderKind, WebhookEventDto } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { WebhookEvent } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { ChannelProviderRegistry } from '../channels/channel-provider.registry.js';
import { ChannelsService } from '../channels/channels.service.js';
import { InvalidChannelPayloadError } from '../channels/contracts/channel-provider.js';
import type { NormalizedEvent } from '../channels/contracts/channel-provider.js';
import { WEBHOOK_EVENT_HANDLER } from './webhook-event.handler.js';
import type { WebhookEventHandler } from './webhook-event.handler.js';
import { MAX_WEBHOOK_ATTEMPTS, WebhookEventQueue } from './webhook-event.queue.js';

const FAILED_LIST_LIMIT = 100;
const SWEEP_BATCH = 100;
const REQUEUE_AFTER_MS = 60_000;
const STUCK_PROCESSING_AFTER_MS = 10 * 60_000;
const ERROR_CODE_MAX_LENGTH = 64;

function toDto(event: WebhookEvent): WebhookEventDto {
  return {
    id: event.id,
    provider: event.provider,
    status: event.status,
    attempts: event.attempts,
    lastErrorCode: event.lastErrorCode,
    receivedAt: event.receivedAt.toISOString(),
    processedAt: event.processedAt?.toISOString() ?? null,
  };
}

/** Error names only: messages can quote customer content. */
function errorCode(error: unknown): string {
  const name = error instanceof Error ? error.name : 'UnknownError';
  return name.slice(0, ERROR_CODE_MAX_LENGTH);
}

function firstAttemptKey(event: Pick<WebhookEvent, 'id' | 'attempts'>): string {
  return `${event.id}-${String(event.attempts)}`;
}

@Injectable()
export class WebhookEventsService {
  private readonly logger = new Logger(WebhookEventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly registry: ChannelProviderRegistry,
    private readonly channels: ChannelsService,
    private readonly queue: WebhookEventQueue,
    @Inject(WEBHOOK_EVENT_HANDLER) private readonly handler: WebhookEventHandler,
  ) {}

  /** Call only after the signature is verified. Stores, then queues; a queue outage is survivable. */
  async ingest(kind: ChannelProviderKind, rawBody: Buffer, payload: unknown): Promise<void> {
    const rawPayload = rawBody.toString('utf8');

    let events: NormalizedEvent[];
    try {
      events = await this.registry.get(kind).parseIncomingEvent(payload);
    } catch (error) {
      if (!(error instanceof InvalidChannelPayloadError)) {
        throw error;
      }
      this.logger.warn(`Stored an invalid ${kind} webhook payload`);
      await this.prisma.webhookEvent.createMany({
        data: {
          provider: kind,
          externalEventId: createHash('sha256').update(rawBody).digest('hex'),
          rawPayload,
          status: WebhookEventStatus.Invalid,
        },
        skipDuplicates: true,
      });
      return;
    }

    const accounts = [...new Set(events.map((event) => event.externalAccountId))];
    const targets = new Map(
      await Promise.all(
        accounts.map(
          async (account) =>
            [account, await this.channels.findRoutingTarget(kind, account)] as const,
        ),
      ),
    );

    await this.prisma.webhookEvent.createMany({
      data: events.map((event) => {
        const target = targets.get(event.externalAccountId);
        return {
          provider: kind,
          externalEventId: event.externalEventId,
          externalAccountId: event.externalAccountId,
          tenantId: target?.tenantId ?? null,
          channelId: target?.channelId ?? null,
          rawPayload,
          status: target ? WebhookEventStatus.Received : WebhookEventStatus.Unroutable,
        };
      }),
      skipDuplicates: true,
    });

    // Includes redelivered events whose earlier enqueue failed; job IDs collapse the rest.
    const pending = await this.prisma.webhookEvent.findMany({
      where: {
        provider: kind,
        externalEventId: { in: events.map((event) => event.externalEventId) },
        status: WebhookEventStatus.Received,
      },
    });
    await this.enqueueAll(pending);
  }

  /** Runs one attempt. Rethrows on failure so the queue applies backoff. */
  async processEvent(eventId: string): Promise<void> {
    const claimed = await this.prisma.webhookEvent.updateManyAndReturn({
      where: { id: eventId, status: WebhookEventStatus.Received },
      data: { status: WebhookEventStatus.Processing, attempts: { increment: 1 } },
    });
    const event = claimed[0];
    if (!event) {
      return;
    }

    try {
      await this.handle(event);
      await this.prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          status: WebhookEventStatus.Processed,
          processedAt: new Date(),
          lastErrorCode: null,
        },
      });
    } catch (error) {
      const code = errorCode(error);
      const exhausted = event.attempts >= MAX_WEBHOOK_ATTEMPTS;
      await this.prisma.webhookEvent.update({
        where: { id: event.id },
        data: {
          status: exhausted ? WebhookEventStatus.Failed : WebhookEventStatus.Received,
          lastErrorCode: code,
        },
      });
      this.logger.warn(
        `Webhook event ${event.id} attempt ${String(event.attempts)} failed: ${code}`,
      );
      if (!exhausted) {
        throw error;
      }
    }
  }

  /** Recovers events whose enqueue failed or whose worker died. */
  async sweep(now: Date = new Date()): Promise<void> {
    await this.prisma.webhookEvent.updateMany({
      where: {
        status: WebhookEventStatus.Processing,
        updatedAt: { lt: new Date(now.getTime() - STUCK_PROCESSING_AFTER_MS) },
      },
      data: { status: WebhookEventStatus.Received },
    });
    const pending = await this.prisma.webhookEvent.findMany({
      where: {
        status: WebhookEventStatus.Received,
        updatedAt: { lt: new Date(now.getTime() - REQUEUE_AFTER_MS) },
      },
      orderBy: { updatedAt: 'asc' },
      take: SWEEP_BATCH,
    });
    await this.enqueueAll(pending);
  }

  async listFailed(tenantId: string): Promise<WebhookEventDto[]> {
    const events = await this.prisma.webhookEvent.findMany({
      where: { tenantId, status: WebhookEventStatus.Failed },
      orderBy: { receivedAt: 'desc' },
      take: FAILED_LIST_LIMIT,
    });
    return events.map(toDto);
  }

  async replay(
    tenantId: string,
    eventId: string,
    actor: { userId: string; requestId: string | null },
  ): Promise<WebhookEventDto> {
    const event = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.webhookEvent.updateManyAndReturn({
        where: { id: eventId, tenantId, status: WebhookEventStatus.Failed },
        data: { status: WebhookEventStatus.Received, attempts: 0 },
      });
      const replayed = updated[0];
      if (!replayed) {
        const exists = await tx.webhookEvent.count({ where: { id: eventId, tenantId } });
        throw exists > 0
          ? new ConflictException({
              code: AuthErrorCode.WebhookEventNotReplayable,
              message: 'Only failed events can be replayed.',
            })
          : new NotFoundException({
              code: AuthErrorCode.WebhookEventNotFound,
              message: 'Webhook event not found.',
            });
      }
      await this.audit.record(
        {
          action: AuditAction.WebhookEventReplayed,
          outcome: 'success',
          tenantId,
          actorUserId: actor.userId,
          targetType: 'webhook_event',
          targetId: eventId,
          requestId: actor.requestId,
          metadata: { provider: replayed.provider },
        },
        tx,
      );
      return replayed;
    });

    // Retained failed jobs hold the earlier ID. If this fails, the sweep picks it up.
    await this.queue.enqueue(event.id, `${event.id}-${randomUUID()}`).catch((error: unknown) => {
      this.logger.warn(`Could not queue replay of ${event.id}: ${errorCode(error)}`);
    });
    return toDto(event);
  }

  private async handle(event: WebhookEvent): Promise<void> {
    if (!event.tenantId || !event.channelId) {
      throw new Error('Webhook event has no routing target');
    }
    const payload: unknown = JSON.parse(event.rawPayload);
    const events = await this.registry.get(event.provider).parseIncomingEvent(payload);
    const normalized = events.find((item) => item.externalEventId === event.externalEventId);
    if (!normalized) {
      throw new Error('Webhook event is missing from its stored payload');
    }
    await this.handler.handle({
      tenantId: event.tenantId,
      channelId: event.channelId,
      event: normalized,
    });
  }

  private async enqueueAll(events: WebhookEvent[]): Promise<void> {
    const results = await Promise.allSettled(
      events.map((event) => this.queue.enqueue(event.id, firstAttemptKey(event))),
    );
    const failures = results.filter((result) => result.status === 'rejected').length;
    if (failures > 0) {
      this.logger.warn(`Could not queue ${String(failures)} webhook events; the sweep will retry`);
    }
  }
}
