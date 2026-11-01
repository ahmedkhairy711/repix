/**
 * Developer POC for `008-whatsapp-cloud-api`. Reads credentials from the local
 * environment and never prints them. Run from `apps/api` after a build:
 *
 *   pnpm whatsapp:poc workspaces
 *   pnpm whatsapp:poc connect <workspaceId>
 *   pnpm whatsapp:poc status <workspaceId>
 *   pnpm whatsapp:poc reply <workspaceId> <text>
 */
import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { INestApplicationContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ChannelProviderKind, ChannelStatus, WebhookEventStatus } from '@repix/contracts';
import { AppModule } from '../app.module.js';
import { PrismaService } from '../common/prisma/prisma.service.js';
import { ChannelProviderRegistry } from '../modules/channels/channel-provider.registry.js';
import { ChannelsService } from '../modules/channels/channels.service.js';

const logger = new Logger('WhatsAppPoc');

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not set in apps/api/.env`);
  }
  return value;
}

async function findChannel(app: INestApplicationContext, workspaceId: string) {
  const channel = await app.get(PrismaService).channel.findFirst({
    where: { tenantId: workspaceId, provider: ChannelProviderKind.WhatsApp },
  });
  if (!channel) {
    throw new Error('This workspace has no WhatsApp channel. Run connect first.');
  }
  return channel;
}

async function listWorkspaces(app: INestApplicationContext): Promise<void> {
  const tenants = await app.get(PrismaService).tenant.findMany({ orderBy: { createdAt: 'asc' } });
  for (const tenant of tenants) {
    logger.log(`${tenant.id}  ${tenant.name}`);
  }
}

async function connect(app: INestApplicationContext, workspaceId: string): Promise<void> {
  const credentials = { accessToken: requireEnv('WHATSAPP_ACCESS_TOKEN') };
  const externalAccountId = requireEnv('WHATSAPP_PHONE_NUMBER_ID');

  const health = await app
    .get(ChannelProviderRegistry)
    .get(ChannelProviderKind.WhatsApp)
    .getConnectionStatus({ credentials, externalAccountId });
  if (health.status !== ChannelStatus.Connected) {
    throw new Error(`Meta rejected the credentials: ${health.errorCode ?? 'unknown'}`);
  }

  const channel = await app.get(ChannelsService).connect(
    workspaceId,
    {
      provider: ChannelProviderKind.WhatsApp,
      externalAccountId,
      displayName: 'WhatsApp test number',
      credentials,
    },
    { userId: null, requestId: null },
  );
  logger.log(`Connected channel ${channel.id} to workspace ${workspaceId}`);
}

async function status(app: INestApplicationContext, workspaceId: string): Promise<void> {
  const channel = await findChannel(app, workspaceId);
  const result = await app.get(ChannelsService).refreshStatus(workspaceId, channel.id);
  logger.log(
    `Status: ${result.status}${result.statusErrorCode ? ` (${result.statusErrorCode})` : ''}`,
  );
}

async function reply(
  app: INestApplicationContext,
  workspaceId: string,
  text: string,
): Promise<void> {
  const channel = await findChannel(app, workspaceId);
  const provider = app.get(ChannelProviderRegistry).get(ChannelProviderKind.WhatsApp);

  const latest = await app.get(PrismaService).webhookEvent.findFirst({
    where: {
      tenantId: workspaceId,
      channelId: channel.id,
      status: { in: [WebhookEventStatus.Received, WebhookEventStatus.Processed] },
    },
    orderBy: { receivedAt: 'desc' },
  });
  const events = latest ? await provider.parseIncomingEvent(JSON.parse(latest.rawPayload)) : [];
  const inbound = events.find(
    (event) => event.kind === 'message' && event.externalEventId === latest?.externalEventId,
  );
  if (!inbound || inbound.kind !== 'message') {
    throw new Error('No inbound message found. Send one to the test number first.');
  }

  const result = await provider.sendTextMessage({
    credentials: await app.get(ChannelsService).getCredentials(workspaceId, channel.id),
    externalAccountId: channel.externalAccountId,
    externalContactId: inbound.externalContactId,
    text,
    idempotencyKey: randomUUID(),
  });
  logger.log(
    result.outcome === 'sent'
      ? `Sent: ${result.externalMessageId}`
      : `Failed: ${result.errorCode} (retryable: ${String(result.retryable)})`,
  );
}

async function main(): Promise<void> {
  const [command, workspaceId, ...rest] = process.argv.slice(2);
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'warn', 'error'],
  });
  try {
    if (command === 'workspaces') {
      await listWorkspaces(app);
    } else if (command === 'connect' && workspaceId) {
      await connect(app, workspaceId);
    } else if (command === 'status' && workspaceId) {
      await status(app, workspaceId);
    } else if (command === 'reply' && workspaceId && rest.length > 0) {
      await reply(app, workspaceId, rest.join(' '));
    } else {
      throw new Error('Usage: workspaces | connect <id> | status <id> | reply <id> <text>');
    }
  } finally {
    await app.close();
  }
}

try {
  await main();
} catch (error) {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
