import { randomUUID } from 'node:crypto';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthErrorCode, ChannelStatus } from '@repix/contracts';
import type { ChannelDto, ChannelProviderKind } from '@repix/contracts';
import {
  decodeSecretBoxKey,
  decryptSecret,
  encryptSecret,
} from '../../common/crypto/secret-box.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { Channel } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { ChannelProviderRegistry } from './channel-provider.registry.js';
import type { ChannelCredentials } from './contracts/channel-provider.js';

const STATUS_CHECK_FAILED_CODE = 'STATUS_CHECK_FAILED';

export interface ConnectChannelInput {
  provider: ChannelProviderKind;
  externalAccountId: string;
  displayName: string;
  credentials: ChannelCredentials;
}

export interface ChannelActor {
  userId: string | null;
  requestId: string | null;
}

function toDto(channel: Channel): ChannelDto {
  return {
    id: channel.id,
    workspaceId: channel.tenantId,
    provider: channel.provider,
    externalAccountId: channel.externalAccountId,
    displayName: channel.displayName,
    status: channel.status,
    statusErrorCode: channel.statusErrorCode,
    lastCheckedAt: channel.lastCheckedAt?.toISOString() ?? null,
    connectedAt: channel.connectedAt.toISOString(),
  };
}

function credentialContext(tenantId: string, channelId: string): string {
  return `${tenantId}:${channelId}`;
}

function channelNotFound(): NotFoundException {
  return new NotFoundException({
    code: AuthErrorCode.ChannelNotFound,
    message: 'Channel not found.',
  });
}

function accountAlreadyLinked(): ConflictException {
  return new ConflictException({
    code: AuthErrorCode.ChannelAccountAlreadyLinked,
    message: 'This account is already connected to another workspace.',
  });
}

function parseCredentials(json: string): ChannelCredentials {
  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== 'object' || parsed === null) {
    throw new TypeError('Stored credentials have an invalid shape');
  }
  return Object.fromEntries(
    Object.entries(parsed).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string',
    ),
  );
}

@Injectable()
export class ChannelsService {
  private readonly encryptionKey: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly registry: ChannelProviderRegistry,
    configService: ConfigService<Env, true>,
  ) {
    this.encryptionKey = decodeSecretBoxKey(
      configService.get('CREDENTIALS_ENCRYPTION_KEY', { infer: true }),
    );
  }

  async list(tenantId: string): Promise<ChannelDto[]> {
    const channels = await this.prisma.channel.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
    });
    return channels.map(toDto);
  }

  /** The connected channel that owns an external account, for routing inbound events. */
  async findRoutingTarget(
    provider: ChannelProviderKind,
    externalAccountId: string,
  ): Promise<{ tenantId: string; channelId: string } | null> {
    const channel = await this.prisma.channel.findFirst({
      where: { provider, externalAccountId, status: { not: ChannelStatus.Disconnected } },
    });
    return channel && { tenantId: channel.tenantId, channelId: channel.id };
  }

  /** Connects an account, or reconnects it when this workspace already owns it. */
  async connect(
    tenantId: string,
    input: ConnectChannelInput,
    actor: ChannelActor,
  ): Promise<ChannelDto> {
    // Fails for a kind with no implementation, so nothing unusable is stored.
    this.registry.get(input.provider);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const existing = await tx.channel.findUnique({
          where: {
            provider_externalAccountId: {
              provider: input.provider,
              externalAccountId: input.externalAccountId,
            },
          },
        });
        if (existing && existing.tenantId !== tenantId) {
          throw accountAlreadyLinked();
        }

        const channelId = existing?.id ?? randomUUID();
        const fields = {
          displayName: input.displayName,
          status: ChannelStatus.Connected,
          statusErrorCode: null,
          connectedAt: new Date(),
        };
        const channel = existing
          ? await tx.channel.update({ where: { id: channelId }, data: fields })
          : await tx.channel.create({
              data: {
                ...fields,
                id: channelId,
                tenantId,
                provider: input.provider,
                externalAccountId: input.externalAccountId,
              },
            });

        const ciphertext = encryptSecret(
          JSON.stringify(input.credentials),
          this.encryptionKey,
          credentialContext(tenantId, channelId),
        );
        await tx.channelCredential.upsert({
          where: { channelId },
          create: { tenantId, channelId, ciphertext },
          update: { ciphertext },
        });

        await this.audit.record(
          {
            action: AuditAction.ChannelConnected,
            outcome: 'success',
            tenantId,
            actorUserId: actor.userId,
            targetType: 'channel',
            targetId: channelId,
            requestId: actor.requestId,
            metadata: { provider: input.provider },
          },
          tx,
        );

        return toDto(channel);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw accountAlreadyLinked();
      }
      throw error;
    }
  }

  async disconnect(tenantId: string, channelId: string, actor: ChannelActor): Promise<ChannelDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.channel.findFirst({ where: { id: channelId, tenantId } });
      if (!existing) {
        throw channelNotFound();
      }

      await tx.channelCredential.deleteMany({ where: { channelId, tenantId } });
      const channel = await tx.channel.update({
        where: { id: channelId },
        data: { status: ChannelStatus.Disconnected, statusErrorCode: null },
      });

      await this.audit.record(
        {
          action: AuditAction.ChannelDisconnected,
          outcome: 'success',
          tenantId,
          actorUserId: actor.userId,
          targetType: 'channel',
          targetId: channelId,
          requestId: actor.requestId,
          metadata: { provider: existing.provider },
        },
        tx,
      );

      return toDto(channel);
    });
  }

  /** Decrypted credentials for internal callers. Never return these from a controller. */
  async getCredentials(tenantId: string, channelId: string): Promise<ChannelCredentials> {
    const credential = await this.prisma.channelCredential.findFirst({
      where: { channelId, tenantId },
    });
    if (!credential) {
      throw channelNotFound();
    }
    return parseCredentials(
      decryptSecret(
        credential.ciphertext,
        this.encryptionKey,
        credentialContext(tenantId, channelId),
      ),
    );
  }

  /** Asks the provider for the connection's health and stores the answer. */
  async refreshStatus(tenantId: string, channelId: string): Promise<ChannelDto> {
    const channel = await this.prisma.channel.findFirst({ where: { id: channelId, tenantId } });
    if (!channel) {
      throw channelNotFound();
    }
    if (channel.status === ChannelStatus.Disconnected) {
      return toDto(channel);
    }

    let status: ChannelStatus = ChannelStatus.NeedsAttention;
    let statusErrorCode: string | null = STATUS_CHECK_FAILED_CODE;
    try {
      const credentials = await this.getCredentials(tenantId, channelId);
      const result = await this.registry.get(channel.provider).getConnectionStatus({
        credentials,
        externalAccountId: channel.externalAccountId,
      });
      status = result.status;
      statusErrorCode = result.errorCode;
    } catch {
      // Unreadable credentials and provider outages both need a person to look.
    }

    const updated = await this.prisma.channel.update({
      where: { id: channelId },
      data: { status, statusErrorCode, lastCheckedAt: new Date() },
    });
    return toDto(updated);
  }
}
