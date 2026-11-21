import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AI_API_KEY_MAX_LENGTH,
  AI_API_KEY_MIN_LENGTH,
  AI_BYO_MAX_MONTHLY_TOKEN_LIMIT,
  AI_DEFAULT_MONTHLY_TOKEN_LIMIT,
  AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT,
  AI_MODEL_CATALOG,
  AiCatalogDto,
  AiConfigMode,
  AiProviderId,
  AiUsageOutcome,
  AuthErrorCode,
  TenantRole,
  UpdateWorkspaceAiConfigInput,
  WorkspaceAiConfigDto,
  findAiModel,
} from '@repix/contracts';
import {
  decodeSecretBoxKey,
  decryptSecret,
  encryptSecret,
} from '../../common/crypto/secret-box.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import { AuditOutcome } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { AiExecutionError } from './ai-provider.port.js';

export interface ResolvedAiCredentials {
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  apiKey: string;
  monthlyTokenLimit: number;
}

function buildSecretContext(tenantId: string): string {
  return `tenant:${tenantId}:ai-config`;
}

function extractKeyHint(rawKey: string): string {
  return rawKey.slice(-4);
}

@Injectable()
export class AiConfigService {
  private readonly encryptionKey: Buffer;
  private readonly defaultProvider: AiProviderId;
  private readonly defaultModel: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<Env, true>,
    private readonly auditService: AuditService,
  ) {
    this.encryptionKey = decodeSecretBoxKey(
      this.configService.get('CREDENTIALS_ENCRYPTION_KEY', { infer: true }),
    );
    this.defaultProvider = this.configService.get('AI_DEFAULT_PROVIDER', { infer: true });
    this.defaultModel = this.configService.get('AI_DEFAULT_MODEL', { infer: true });
  }

  getCatalog(): AiCatalogDto {
    return {
      defaultProvider: this.defaultProvider,
      defaultModel: this.defaultModel,
      defaultMonthlyTokenLimit: AI_DEFAULT_MONTHLY_TOKEN_LIMIT,
      managedMaxMonthlyTokenLimit: AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT,
      byoMaxMonthlyTokenLimit: AI_BYO_MAX_MONTHLY_TOKEN_LIMIT,
      models: [...AI_MODEL_CATALOG],
    };
  }

  async getEffectiveConfig(tenantId: string, role: TenantRole): Promise<WorkspaceAiConfigDto> {
    const row = await this.prisma.tenantAiConfig.findUnique({
      where: { tenantId },
      include: { updatedByUser: { select: { fullName: true } } },
    });

    if (!row) {
      return {
        mode: AiConfigMode.Managed,
        provider: this.defaultProvider,
        model: this.defaultModel,
        hasApiKey: false,
        apiKeyHint: null,
        monthlyTokenLimit: AI_DEFAULT_MONTHLY_TOKEN_LIMIT,
        autoReplyEnabled: false,
        version: 0,
        updatedByName: null,
        updatedAt: null,
      };
    }

    const canSeeKeyMetadata = role === TenantRole.Owner || role === TenantRole.Admin;
    return {
      mode: row.mode,
      provider: row.provider,
      model: row.model,
      hasApiKey: canSeeKeyMetadata ? row.encryptedApiKey !== null : false,
      apiKeyHint: canSeeKeyMetadata ? row.apiKeyHint : null,
      monthlyTokenLimit: row.monthlyTokenLimit,
      autoReplyEnabled: row.autoReplyEnabled,
      version: row.version,
      updatedByName: row.updatedByUser?.fullName ?? null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async getMonthlyTokenLimit(tenantId: string): Promise<number> {
    const row = await this.prisma.tenantAiConfig.findUnique({
      where: { tenantId },
      select: { monthlyTokenLimit: true },
    });
    return row?.monthlyTokenLimit ?? AI_DEFAULT_MONTHLY_TOKEN_LIMIT;
  }

  async updateConfig(
    tenantId: string,
    actorUserId: string,
    input: UpdateWorkspaceAiConfigInput,
    requestId?: string | null,
  ): Promise<WorkspaceAiConfigDto> {
    const modelEntry = findAiModel(input.provider, input.model);
    if (!modelEntry) {
      throw new BadRequestException({
        code: AuthErrorCode.AiModelProviderMismatch,
        message: 'Selected model does not belong to the chosen AI provider',
      });
    }

    const maxLimit =
      input.mode === AiConfigMode.ByoKey
        ? AI_BYO_MAX_MONTHLY_TOKEN_LIMIT
        : AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT;
    if (
      !Number.isInteger(input.monthlyTokenLimit) ||
      input.monthlyTokenLimit < 1 ||
      input.monthlyTokenLimit > maxLimit
    ) {
      throw new BadRequestException({
        code: AuthErrorCode.ValidationError,
        message: `monthlyTokenLimit must be an integer between 1 and ${maxLimit}`,
      });
    }

    const trimmedKey = input.apiKey !== undefined ? input.apiKey.trim() : undefined;
    if (trimmedKey !== undefined) {
      if (trimmedKey.length < AI_API_KEY_MIN_LENGTH || trimmedKey.length > AI_API_KEY_MAX_LENGTH) {
        throw new BadRequestException({
          code: AuthErrorCode.ValidationError,
          message: `apiKey length must be between ${AI_API_KEY_MIN_LENGTH} and ${AI_API_KEY_MAX_LENGTH} characters`,
        });
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.tenantAiConfig.findUnique({ where: { tenantId } });
      const currentVersion = existing?.version ?? 0;

      if (input.expectedVersion !== currentVersion) {
        throw new ConflictException({
          code: AuthErrorCode.AiConfigVersionConflict,
          message: 'Workspace AI configuration was modified by another request',
        });
      }

      let encryptedApiKey: string | null = null;
      let apiKeyHint: string | null = null;
      let keyRotated = false;
      let keyRemoved = false;

      if (input.mode === AiConfigMode.ByoKey) {
        const providerChanged = existing !== null && existing.provider !== input.provider;
        if (trimmedKey !== undefined) {
          encryptedApiKey = encryptSecret(
            trimmedKey,
            this.encryptionKey,
            buildSecretContext(tenantId),
          );
          apiKeyHint = extractKeyHint(trimmedKey);
          keyRotated = true;
        } else if (existing?.encryptedApiKey && !providerChanged) {
          encryptedApiKey = existing.encryptedApiKey;
          apiKeyHint = existing.apiKeyHint;
        } else {
          throw new BadRequestException({
            code: AuthErrorCode.AiApiKeyRequired,
            message: 'An API key is required when enabling BYO-Key mode or switching BYO providers',
          });
        }
      } else if (existing?.encryptedApiKey) {
        keyRemoved = true;
      }

      const nextAutoReplyEnabled = input.autoReplyEnabled ?? existing?.autoReplyEnabled ?? false;

      const saved = existing
        ? await tx.tenantAiConfig.update({
            where: { id: existing.id, version: existing.version },
            data: {
              mode: input.mode,
              provider: input.provider,
              model: input.model,
              encryptedApiKey,
              apiKeyHint,
              monthlyTokenLimit: input.monthlyTokenLimit,
              autoReplyEnabled: nextAutoReplyEnabled,
              version: { increment: 1 },
              updatedByUserId: actorUserId,
            },
            include: { updatedByUser: { select: { fullName: true } } },
          })
        : await tx.tenantAiConfig.create({
            data: {
              tenantId,
              mode: input.mode,
              provider: input.provider,
              model: input.model,
              encryptedApiKey,
              apiKeyHint,
              monthlyTokenLimit: input.monthlyTokenLimit,
              autoReplyEnabled: nextAutoReplyEnabled,
              version: 1,
              updatedByUserId: actorUserId,
            },
            include: { updatedByUser: { select: { fullName: true } } },
          });

      await this.auditService.record(
        {
          action: AuditAction.AiConfigUpdated,
          outcome: AuditOutcome.success,
          tenantId,
          actorUserId,
          targetType: 'tenant_ai_config',
          targetId: saved.id,
          requestId,
          metadata: {
            mode: saved.mode,
            provider: saved.provider,
            model: saved.model,
            monthlyTokenLimit: saved.monthlyTokenLimit,
            autoReplyEnabled: saved.autoReplyEnabled,
          },
        },
        tx,
      );

      if (keyRotated) {
        await this.auditService.record(
          {
            action: AuditAction.AiConfigKeyRotated,
            outcome: AuditOutcome.success,
            tenantId,
            actorUserId,
            targetType: 'tenant_ai_config',
            targetId: saved.id,
            requestId,
            metadata: { provider: saved.provider, model: saved.model },
          },
          tx,
        );
      }

      if (keyRemoved) {
        await this.auditService.record(
          {
            action: AuditAction.AiConfigKeyRemoved,
            outcome: AuditOutcome.success,
            tenantId,
            actorUserId,
            targetType: 'tenant_ai_config',
            targetId: saved.id,
            requestId,
            metadata: { previousProvider: existing?.provider ?? null },
          },
          tx,
        );
      }

      return {
        mode: saved.mode,
        provider: saved.provider,
        model: saved.model,
        hasApiKey: saved.encryptedApiKey !== null,
        apiKeyHint: saved.apiKeyHint,
        monthlyTokenLimit: saved.monthlyTokenLimit,
        autoReplyEnabled: saved.autoReplyEnabled,
        version: saved.version,
        updatedByName: saved.updatedByUser?.fullName ?? null,
        updatedAt: saved.updatedAt.toISOString(),
      };
    });
  }

  getManagedApiKey(provider: AiProviderId): string {
    switch (provider) {
      case AiProviderId.Gemini:
        return this.configService.get('AI_GEMINI_API_KEY', { infer: true });
      case AiProviderId.OpenAi:
        return this.configService.get('AI_OPENAI_API_KEY', { infer: true });
      case AiProviderId.Anthropic:
        return this.configService.get('AI_ANTHROPIC_API_KEY', { infer: true });
      default: {
        const exhaustive: never = provider;
        throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
      }
    }
  }

  async resolveCredentialsForExecution(tenantId: string): Promise<ResolvedAiCredentials> {
    const row = await this.prisma.tenantAiConfig.findUnique({ where: { tenantId } });
    const mode: AiConfigMode = row?.mode ?? AiConfigMode.Managed;
    const provider: AiProviderId = row?.provider ?? this.defaultProvider;
    const model = row?.model ?? this.defaultModel;
    const monthlyTokenLimit = row?.monthlyTokenLimit ?? AI_DEFAULT_MONTHLY_TOKEN_LIMIT;

    if (mode === AiConfigMode.ByoKey) {
      if (!row?.encryptedApiKey) {
        throw new AiExecutionError(
          AiUsageOutcome.ProviderNotConfigured,
          AuthErrorCode.AiProviderNotConfigured,
          'Workspace BYO-Key credentials are missing',
        );
      }
      const apiKey = decryptSecret(
        row.encryptedApiKey,
        this.encryptionKey,
        buildSecretContext(tenantId),
      );
      return { mode, provider, model, apiKey, monthlyTokenLimit };
    }

    const managedKey = this.getManagedApiKey(provider);
    if (managedKey.length === 0) {
      throw new AiExecutionError(
        AiUsageOutcome.ProviderNotConfigured,
        AuthErrorCode.AiProviderNotConfigured,
        `Platform managed credentials for ${provider} are not configured`,
      );
    }

    return { mode, provider, model, apiKey: managedKey, monthlyTokenLimit };
  }

  async resolveDraftOrSavedCredentialsForTest(
    tenantId: string,
    draft?: {
      mode?: AiConfigMode;
      provider?: AiProviderId;
      model?: string;
      apiKey?: string;
    },
  ): Promise<{ mode: AiConfigMode; provider: AiProviderId; model: string; apiKey: string | null }> {
    const row = await this.prisma.tenantAiConfig.findUnique({ where: { tenantId } });
    const mode: AiConfigMode = draft?.mode ?? row?.mode ?? AiConfigMode.Managed;
    const provider: AiProviderId = draft?.provider ?? row?.provider ?? this.defaultProvider;
    const model = draft?.model ?? row?.model ?? this.defaultModel;

    if (!findAiModel(provider, model)) {
      throw new BadRequestException({
        code: AuthErrorCode.AiModelProviderMismatch,
        message: 'Selected model does not belong to the chosen AI provider',
      });
    }

    if (mode === AiConfigMode.ByoKey) {
      const trimmed = draft?.apiKey?.trim();
      if (trimmed !== undefined && trimmed.length > 0) {
        if (trimmed.length < AI_API_KEY_MIN_LENGTH || trimmed.length > AI_API_KEY_MAX_LENGTH) {
          throw new BadRequestException({
            code: AuthErrorCode.ValidationError,
            message: `apiKey length must be between ${AI_API_KEY_MIN_LENGTH} and ${AI_API_KEY_MAX_LENGTH} characters`,
          });
        }
        return { mode, provider, model, apiKey: trimmed };
      }

      if (row?.encryptedApiKey && row.provider === provider) {
        const decrypted = decryptSecret(
          row.encryptedApiKey,
          this.encryptionKey,
          buildSecretContext(tenantId),
        );
        return { mode, provider, model, apiKey: decrypted };
      }

      throw new BadRequestException({
        code: AuthErrorCode.AiApiKeyRequired,
        message: 'Provide an API key to test BYO-Key mode',
      });
    }

    const managedKey = this.getManagedApiKey(provider);
    if (managedKey.length === 0) {
      throw new ServiceUnavailableException({
        code: AuthErrorCode.AiProviderNotConfigured,
        message: `Platform managed credentials for ${provider} are not configured`,
      });
    }

    return { mode, provider, model, apiKey: managedKey };
  }
}
