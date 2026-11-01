import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ChannelProviderKind, WebhookEventStatus } from '@repix/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/common/prisma/prisma.service.js';
import { CHANNEL_PROVIDERS } from '../src/modules/channels/channel-provider.registry.js';
import { ChannelsService } from '../src/modules/channels/channels.service.js';
import type {
  NormalizedMessageEvent,
  NormalizedStatusEvent,
} from '../src/modules/channels/contracts/channel-provider.js';
import { ConversationIngestionService } from '../src/modules/conversations/conversation-ingestion.service.js';
import {
  FAKE_SIGNATURE_HEADER,
  FAKE_WEBHOOK_SECRET,
  FakeChannelProvider,
} from './support/fake-channel-provider.js';

const ACTOR = { userId: null, requestId: null };

function messageEvent(overrides: Partial<NormalizedMessageEvent> = {}): NormalizedMessageEvent {
  return {
    kind: 'message',
    provider: ChannelProviderKind.WhatsApp,
    externalEventId: 'evt-1',
    externalAccountId: 'account-1',
    externalMessageId: 'msg-1',
    externalConversationId: 'customer-1',
    externalContactId: 'customer-1',
    contactDisplayName: 'Customer One',
    direction: 'inbound',
    messageType: 'text',
    text: 'hello',
    attachments: [],
    occurredAt: new Date('2026-11-01T10:00:00.000Z'),
    ...overrides,
  };
}

function statusEvent(
  status: NormalizedStatusEvent['status'],
  errorCode: string | null = null,
): NormalizedStatusEvent {
  return {
    kind: 'status',
    provider: ChannelProviderKind.WhatsApp,
    externalEventId: `out-1:${status}`,
    externalAccountId: 'account-1',
    externalMessageId: 'out-1',
    status,
    errorCode,
    occurredAt: new Date('2026-11-01T10:05:00.000Z'),
  };
}

describe('Conversations core (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let ingestion: ConversationIngestionService;
  let channels: ChannelsService;

  async function createWorkspace(name: string, account: string) {
    const tenant = await prisma.tenant.create({ data: { name, slug: `${name}-${account}` } });
    const channel = await channels.connect(
      tenant.id,
      {
        provider: ChannelProviderKind.WhatsApp,
        externalAccountId: account,
        displayName: name,
        credentials: { accessToken: 'valid-token' },
      },
      ACTOR,
    );
    return { tenantId: tenant.id, channelId: channel.id };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CHANNEL_PROVIDERS)
      .useValue([new FakeChannelProvider(ChannelProviderKind.WhatsApp)])
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, ['http://localhost:5173']);
    await app.init();

    prisma = app.get(PrismaService);
    ingestion = app.get(ConversationIngestionService);
    channels = app.get(ChannelsService);
  });

  beforeEach(async () => {
    await vi.waitFor(
      async () => {
        const inFlight = await prisma.webhookEvent.count({
          where: { status: { in: [WebhookEventStatus.Received, WebhookEventStatus.Processing] } },
        });
        if (inFlight > 0) {
          throw new Error('Webhook events are still processing');
        }
      },
      { timeout: 10_000, interval: 50 },
    );
    await prisma.webhookEvent.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.tenant.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  it('stores a signed WhatsApp-style delivery as a contact, conversation, and message', async () => {
    const { tenantId, channelId } = await createWorkspace('noor', 'account-1');
    const body = JSON.stringify({
      id: 'evt-http',
      account: 'account-1',
      at: '2026-11-01T10:00:00.000Z',
      message: { id: 'msg-http', from: 'customer-1', type: 'text', text: 'hello' },
    });

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/whatsapp')
      .set('Content-Type', 'application/json')
      .set(
        FAKE_SIGNATURE_HEADER,
        createHmac('sha256', FAKE_WEBHOOK_SECRET).update(body).digest('hex'),
      )
      .send(body)
      .expect(200);

    await vi.waitFor(
      async () => {
        await expect(prisma.message.count()).resolves.toBe(1);
      },
      { timeout: 10_000, interval: 100 },
    );
    const conversation = await prisma.conversation.findFirstOrThrow({
      include: { contact: true, messages: true },
    });
    expect(conversation).toMatchObject({
      tenantId,
      channelId,
      status: 'open',
      version: 1,
      contact: { tenantId, externalContactId: 'customer-1' },
      messages: [
        { tenantId, direction: 'inbound', source: 'customer', text: 'hello', deliveryStatus: null },
      ],
    });
  });

  it('stores a repeated event once and leaves the conversation unchanged', async () => {
    const target = await createWorkspace('noor', 'account-1');

    await ingestion.handle({ ...target, event: messageEvent() });
    const before = await prisma.conversation.findFirstOrThrow();
    await ingestion.handle({ ...target, event: messageEvent() });

    await expect(prisma.message.count()).resolves.toBe(1);
    await expect(prisma.contact.count()).resolves.toBe(1);
    const after = await prisma.conversation.findFirstOrThrow();
    expect(after.updatedAt).toEqual(before.updatedAt);
  });

  it('keeps one conversation per customer and never moves its times backwards', async () => {
    const target = await createWorkspace('noor', 'account-1');
    const later = new Date('2026-11-01T11:00:00.000Z');

    await ingestion.handle({ ...target, event: messageEvent() });
    await ingestion.handle({
      ...target,
      event: messageEvent({
        externalEventId: 'evt-2',
        externalMessageId: 'msg-2',
        occurredAt: later,
      }),
    });
    await ingestion.handle({
      ...target,
      event: messageEvent({
        externalEventId: 'evt-0',
        externalMessageId: 'msg-0',
        occurredAt: new Date('2026-11-01T09:00:00.000Z'),
      }),
    });

    const conversations = await prisma.conversation.findMany();
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({ lastMessageAt: later, lastInboundAt: later });
    await expect(prisma.message.count()).resolves.toBe(3);
  });

  it('reopens a closed conversation with a higher version', async () => {
    const target = await createWorkspace('noor', 'account-1');
    await ingestion.handle({ ...target, event: messageEvent() });
    await prisma.conversation.updateMany({ data: { status: 'closed' } });

    await ingestion.handle({
      ...target,
      event: messageEvent({ externalEventId: 'evt-2', externalMessageId: 'msg-2' }),
    });

    await expect(prisma.conversation.findFirstOrThrow()).resolves.toMatchObject({
      status: 'open',
      version: 2,
    });
  });

  it('updates the contact name only when one is sent', async () => {
    const target = await createWorkspace('noor', 'account-1');
    await ingestion.handle({ ...target, event: messageEvent() });
    await ingestion.handle({
      ...target,
      event: messageEvent({
        externalEventId: 'evt-2',
        externalMessageId: 'msg-2',
        contactDisplayName: null,
      }),
    });
    expect((await prisma.contact.findFirstOrThrow()).displayName).toBe('Customer One');

    await ingestion.handle({
      ...target,
      event: messageEvent({
        externalEventId: 'evt-3',
        externalMessageId: 'msg-3',
        contactDisplayName: 'Renamed',
      }),
    });
    expect((await prisma.contact.findFirstOrThrow()).displayName).toBe('Renamed');
  });

  it('stores attachment metadata', async () => {
    const target = await createWorkspace('noor', 'account-1');
    const attachment = { kind: 'image', mimeType: 'image/jpeg', externalId: 'media-1' };

    await ingestion.handle({
      ...target,
      event: messageEvent({ messageType: 'attachment', text: 'price?', attachments: [attachment] }),
    });

    await expect(prisma.message.findFirstOrThrow()).resolves.toMatchObject({
      type: 'attachment',
      text: 'price?',
      attachments: [attachment],
    });
  });

  it('keeps the same customer ID separate across workspaces', async () => {
    const a = await createWorkspace('noor', 'account-a');
    const b = await createWorkspace('salma', 'account-b');

    await ingestion.handle({ ...a, event: messageEvent({ externalAccountId: 'account-a' }) });
    await ingestion.handle({ ...b, event: messageEvent({ externalAccountId: 'account-b' }) });

    for (const target of [a, b]) {
      // oxlint-disable-next-line no-await-in-loop -- one assertion per workspace
      const conversations = await prisma.conversation.findMany({
        where: { tenantId: target.tenantId },
        include: { contact: true, messages: true },
      });
      expect(conversations).toHaveLength(1);
      expect(conversations[0]?.contact.tenantId).toBe(target.tenantId);
      expect(conversations[0]?.messages.map((message) => message.tenantId)).toEqual([
        target.tenantId,
      ]);
    }
  });

  it('moves delivery status forward only and ignores unknown messages', async () => {
    const target = await createWorkspace('noor', 'account-1');
    await ingestion.handle({ ...target, event: messageEvent() });
    const conversation = await prisma.conversation.findFirstOrThrow();
    const outbound = await prisma.message.create({
      data: {
        tenantId: target.tenantId,
        channelId: target.channelId,
        conversationId: conversation.id,
        externalMessageId: 'out-1',
        direction: 'outbound',
        source: 'agent',
        type: 'text',
        text: 'reply',
        deliveryStatus: 'pending',
        occurredAt: new Date(),
      },
    });
    const statusOf = async () =>
      (await prisma.message.findUniqueOrThrow({ where: { id: outbound.id } })).deliveryStatus;

    await ingestion.handle({ ...target, event: statusEvent('sent') });
    expect(await statusOf()).toBe('sent');
    await ingestion.handle({ ...target, event: statusEvent('read') });
    await ingestion.handle({ ...target, event: statusEvent('delivered') });
    expect(await statusOf()).toBe('read');
    await ingestion.handle({ ...target, event: statusEvent('failed', 'META_131047') });
    expect(await statusOf()).toBe('read');

    await prisma.message.update({ where: { id: outbound.id }, data: { deliveryStatus: 'sent' } });
    await ingestion.handle({ ...target, event: statusEvent('failed', 'META_131047') });
    await expect(
      prisma.message.findUniqueOrThrow({ where: { id: outbound.id } }),
    ).resolves.toMatchObject({ deliveryStatus: 'failed', deliveryErrorCode: 'META_131047' });

    await expect(
      ingestion.handle({
        ...target,
        event: { ...statusEvent('read'), externalMessageId: 'not-sent-by-repix' },
      }),
    ).resolves.toBeUndefined();
  });

  it('ignores a status reported for another workspace’s message', async () => {
    const a = await createWorkspace('noor', 'account-a');
    const b = await createWorkspace('salma', 'account-b');
    await ingestion.handle({ ...a, event: messageEvent({ externalAccountId: 'account-a' }) });
    const conversation = await prisma.conversation.findFirstOrThrow();
    await prisma.message.create({
      data: {
        tenantId: a.tenantId,
        channelId: a.channelId,
        conversationId: conversation.id,
        externalMessageId: 'out-1',
        direction: 'outbound',
        source: 'agent',
        type: 'text',
        deliveryStatus: 'sent',
        occurredAt: new Date(),
      },
    });

    await ingestion.handle({
      tenantId: b.tenantId,
      channelId: a.channelId,
      event: statusEvent('read'),
    });

    await expect(
      prisma.message.findFirstOrThrow({ where: { externalMessageId: 'out-1' } }),
    ).resolves.toMatchObject({ deliveryStatus: 'sent' });
  });
});
