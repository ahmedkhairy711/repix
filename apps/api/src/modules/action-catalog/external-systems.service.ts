import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AuthErrorCode,
  CreateExternalSystemInput,
  EXTERNAL_SYSTEM_LIMIT,
  ExecutionMode,
  ExternalSystemDto,
  ExternalSystemStatus,
  ExternalSystemWithSecretsDto,
  RotateExternalSystemSecretsInput,
  TestSystemHandshakeResultDto,
  UpdateExternalSystemInput,
  WorkspaceAccessState,
} from '@repix/contracts';
import { decodeSecretBoxKey } from '../../common/crypto/secret-box.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import { NodeEnv } from '../../config/env.validation.js';
import { AuditOutcome, type ExternalSystem } from '../../generated/prisma/client.js';
import { ExecutionTargetSystem } from '../action-executor/execution-transport.port.js';
import { SafeHttpTransport } from '../action-executor/safe-http.transport.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { evaluateTenantSubscription } from '../tenants/tenant-entitlements.policy.js';
import {
  buildCreatedSystemSecrets,
  buildRotatedSystemSecrets,
  decryptSystemSecrets,
  ensureServerActAsSecrets,
  generatePublicKey,
  secretContext,
  toExternalSystemDto,
  validateSystemBaseUrlAndDomains,
} from './external-system-secrets.helper.js';

@Injectable()
export class ExternalSystemsService {
  private readonly encryptionKey: Buffer;
  private readonly requireHttps: boolean;
  private readonly allowLocalLoopback: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<Env, true>,
    private readonly auditService: AuditService,
    private readonly safeHttpTransport: SafeHttpTransport,
  ) {
    this.encryptionKey = decodeSecretBoxKey(
      this.configService.get('CREDENTIALS_ENCRYPTION_KEY', { infer: true }),
    );
    const isProd = this.configService.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
    this.requireHttps = isProd;
    this.allowLocalLoopback =
      !isProd && this.configService.get('ALLOW_LOCAL_DEV_EGRESS', { infer: true });
  }

  private get urlValidationOpts() {
    return { requireHttps: this.requireHttps, allowLocalLoopback: this.allowLocalLoopback };
  }

  async list(tenantId: string): Promise<ExternalSystemDto[]> {
    const rows = await this.prisma.externalSystem.findMany({
      where: { tenantId },
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map((row) => toExternalSystemDto(row));
  }

  async getById(tenantId: string, systemId: string): Promise<ExternalSystemDto> {
    const row = await this.prisma.externalSystem.findFirst({ where: { id: systemId, tenantId } });
    if (!row) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found',
      });
    }
    return toExternalSystemDto(row);
  }

  async create(
    tenantId: string,
    actorUserId: string,
    input: CreateExternalSystemInput,
    requestId?: string | null,
  ): Promise<ExternalSystemWithSecretsDto> {
    const [count, tenant] = await Promise.all([
      this.prisma.externalSystem.count({ where: { tenantId } }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { status: true, planTier: true, trialEndsAt: true, statusReason: true },
      }),
    ]);
    const subscription = evaluateTenantSubscription(
      tenant ?? { status: 'active', planTier: 'trial', trialEndsAt: null, statusReason: null },
    );
    const maxAllowed = Math.min(
      EXTERNAL_SYSTEM_LIMIT,
      subscription.entitlements.maxExternalSystems,
    );
    if (count >= maxAllowed) {
      throw new ConflictException({
        code: AuthErrorCode.ExternalSystemLimitReached,
        message: `Workspace plan allows up to ${String(maxAllowed)} external systems`,
      });
    }

    const { baseUrl, allowedDomains } = validateSystemBaseUrlAndDomains(
      input.baseUrl,
      input.allowedDomains,
      this.urlValidationOpts,
    );

    const systemId = randomUUID();
    const secrets = buildCreatedSystemSecrets(
      input.executionMode,
      this.encryptionKey,
      secretContext(tenantId, systemId),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.externalSystem.create({
        data: {
          id: systemId,
          tenantId,
          name: input.name.trim(),
          environment: input.environment,
          executionMode: input.executionMode,
          baseUrl,
          allowedDomains,
          identityEndpoint: input.identityEndpoint?.trim() || null,
          handshakeEndpoint: input.handshakeEndpoint?.trim() || null,
          publicKey: generatePublicKey(input.environment),
          encryptedSigningSecret: secrets.encryptedSigningSecret,
          encryptedServiceApiKey: secrets.encryptedServiceApiKey,
          encryptedJwtSigningSecret: secrets.encryptedJwtSigningSecret,
          status: ExternalSystemStatus.Active,
          updatedByUserId: actorUserId,
        },
      });

      await this.auditService.record(
        {
          action: AuditAction.ExternalSystemCreated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'external_system',
          targetId: row.id,
          requestId,
          metadata: {
            environment: row.environment,
            executionMode: row.executionMode,
            allowedDomains: row.allowedDomains,
          },
        },
        tx,
      );

      return row;
    });

    return { system: toExternalSystemDto(created), generatedSecrets: secrets.generatedSecrets };
  }

  async update(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: UpdateExternalSystemInput,
    requestId?: string | null,
  ): Promise<ExternalSystemWithSecretsDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.externalSystem.findFirst({ where: { id: systemId, tenantId } });
      if (!existing) {
        throw new NotFoundException({
          code: AuthErrorCode.ExternalSystemNotFound,
          message: 'External system not found',
        });
      }
      if (existing.version !== input.expectedVersion) {
        throw new ConflictException({
          code: AuthErrorCode.ExternalSystemVersionConflict,
          message: 'External system was modified by another request',
        });
      }

      const validated = validateSystemBaseUrlAndDomains(
        input.baseUrl !== undefined ? input.baseUrl : existing.baseUrl,
        input.allowedDomains !== undefined ? input.allowedDomains : existing.allowedDomains,
        this.urlValidationOpts,
      );
      const nextMode = input.executionMode ?? existing.executionMode;
      const ensured = ensureServerActAsSecrets(
        existing,
        nextMode,
        this.encryptionKey,
        secretContext(tenantId, existing.id),
      );

      const updated = await tx.externalSystem.update({
        where: { id: existing.id, version: existing.version },
        data: {
          name: input.name !== undefined ? input.name.trim() : existing.name,
          executionMode: nextMode,
          baseUrl: validated.baseUrl,
          allowedDomains: validated.allowedDomains,
          identityEndpoint:
            input.identityEndpoint !== undefined
              ? input.identityEndpoint?.trim() || null
              : existing.identityEndpoint,
          handshakeEndpoint:
            input.handshakeEndpoint !== undefined
              ? input.handshakeEndpoint?.trim() || null
              : existing.handshakeEndpoint,
          status: input.status ?? existing.status,
          encryptedServiceApiKey: ensured.encryptedServiceApiKey,
          encryptedJwtSigningSecret: ensured.encryptedJwtSigningSecret,
          version: { increment: 1 },
          updatedByUserId: actorUserId,
        },
      });

      await this.auditService.record(
        {
          action: AuditAction.ExternalSystemUpdated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'external_system',
          targetId: updated.id,
          requestId,
          metadata: { executionMode: updated.executionMode, status: updated.status },
        },
        tx,
      );

      return { system: toExternalSystemDto(updated), generatedSecrets: ensured.generatedSecrets };
    });
  }

  async rotateSecrets(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    input: RotateExternalSystemSecretsInput,
    requestId?: string | null,
  ): Promise<ExternalSystemWithSecretsDto> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.externalSystem.findFirst({ where: { id: systemId, tenantId } });
      if (!existing) {
        throw new NotFoundException({
          code: AuthErrorCode.ExternalSystemNotFound,
          message: 'External system not found',
        });
      }
      if (existing.version !== input.expectedVersion) {
        throw new ConflictException({
          code: AuthErrorCode.ExternalSystemVersionConflict,
          message: 'External system was modified by another request',
        });
      }

      const rotated = buildRotatedSystemSecrets(
        existing,
        input,
        this.encryptionKey,
        secretContext(tenantId, existing.id),
      );

      const updated = await tx.externalSystem.update({
        where: { id: existing.id, version: existing.version },
        data: {
          encryptedServiceApiKey: rotated.encryptedServiceApiKey,
          encryptedJwtSigningSecret: rotated.encryptedJwtSigningSecret,
          encryptedSigningSecret: rotated.encryptedSigningSecret,
          version: { increment: 1 },
          updatedByUserId: actorUserId,
        },
      });

      await this.auditService.record(
        {
          action: AuditAction.ExternalSystemSecretsRotated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'external_system',
          targetId: updated.id,
          requestId,
          metadata: {
            rotatedServiceApiKey: Boolean(input.rotateServiceApiKey),
            rotatedJwtSigningSecret: Boolean(input.rotateJwtSigningSecret),
            rotatedSigningSecret: Boolean(input.rotateSigningSecret),
          },
        },
        tx,
      );

      return { system: toExternalSystemDto(updated), generatedSecrets: rotated.generatedSecrets };
    });
  }

  async resolveForExecution(tenantId: string, systemId: string): Promise<ExecutionTargetSystem> {
    const row = await this.prisma.externalSystem.findFirst({ where: { id: systemId, tenantId } });
    if (!row) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found',
      });
    }
    const { serviceApiKey, signingSecret } = decryptSystemSecrets(row, this.encryptionKey);
    return {
      id: row.id,
      baseUrl: row.baseUrl,
      allowedDomains: row.allowedDomains,
      executionMode: row.executionMode,
      identityEndpoint: row.identityEndpoint,
      serviceApiKey,
      signingSecret,
    };
  }

  async resolveByPublicKey(publicKey: string): Promise<{
    tenantId: string;
    system: ExternalSystem;
    jwtSigningSecret: string | null;
    signingSecret: string | null;
    serviceApiKey: string | null;
  } | null> {
    const row = await this.prisma.externalSystem.findUnique({
      where: { publicKey },
      include: {
        tenant: { select: { status: true, planTier: true, trialEndsAt: true, statusReason: true } },
      },
    });
    if (!row || row.status !== ExternalSystemStatus.Active) {
      return null;
    }
    const subscription = evaluateTenantSubscription(row.tenant);
    if (subscription.accessState === WorkspaceAccessState.Suspended) {
      throw new ForbiddenException({
        code: AuthErrorCode.WorkspaceSuspended,
        message: subscription.statusReason ?? 'This workspace is currently suspended.',
      });
    }
    if (subscription.accessState === WorkspaceAccessState.TrialExpired) {
      throw new ForbiddenException({
        code: AuthErrorCode.TrialExpired,
        message: 'The workspace trial period has expired. Please upgrade to continue.',
      });
    }
    const secrets = decryptSystemSecrets(row, this.encryptionKey);
    return { tenantId: row.tenantId, system: row, ...secrets };
  }

  async testHandshake(
    tenantId: string,
    systemId: string,
    actorUserId: string,
    requestId?: string | null,
  ): Promise<TestSystemHandshakeResultDto> {
    const row = await this.prisma.externalSystem.findFirst({ where: { id: systemId, tenantId } });
    if (!row) {
      throw new NotFoundException({
        code: AuthErrorCode.ExternalSystemNotFound,
        message: 'External system not found',
      });
    }

    if (row.executionMode !== ExecutionMode.ServerActAs) {
      return {
        ok: true,
        executionMode: row.executionMode,
        targetUrl: row.baseUrl,
        httpStatus: null,
        latencyMs: 0,
        errorCode: null,
        message:
          'System uses browser/user-token mode; no server-side Act-As handshake is required.',
      };
    }

    const { serviceApiKey, signingSecret } = decryptSystemSecrets(row, this.encryptionKey);
    const endpoint = row.handshakeEndpoint ?? '/api/repix/ping';

    if (!serviceApiKey || !signingSecret) {
      return {
        ok: false,
        executionMode: row.executionMode,
        targetUrl: `${row.baseUrl}${endpoint}`,
        httpStatus: null,
        latencyMs: 0,
        errorCode: 'MISSING_SECRETS',
        message: 'Rotate secrets first to generate server_act_as credentials',
      };
    }

    const probe = await this.safeHttpTransport.testServerActAsHandshake({
      baseUrl: row.baseUrl,
      allowedDomains: row.allowedDomains,
      handshakeEndpoint: endpoint,
      serviceApiKey,
      signingSecret,
    });

    await this.auditService.record({
      action: AuditAction.ExternalSystemHandshakeTested,
      outcome: probe.ok ? AuditOutcome.success : AuditOutcome.failure,
      tenantId,
      actorUserId,
      targetType: 'external_system',
      targetId: row.id,
      requestId,
      metadata: { httpStatus: probe.httpStatus, latencyMs: probe.latencyMs },
    });

    return {
      ok: probe.ok,
      executionMode: row.executionMode,
      targetUrl: `${row.baseUrl}${endpoint}`,
      httpStatus: probe.httpStatus,
      latencyMs: probe.latencyMs,
      errorCode: probe.ok ? null : 'HANDSHAKE_FAILED',
      message: probe.ok ? 'Handshake succeeded' : (probe.error ?? 'Handshake failed'),
    };
  }
}
