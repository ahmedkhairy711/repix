import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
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
} from '@repix/contracts';
import {
  decodeSecretBoxKey,
  decryptSecret,
  encryptSecret,
} from '../../common/crypto/secret-box.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { NodeEnv, type Env } from '../../config/env.validation.js';
import { AuditOutcome } from '../../generated/prisma/client.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import {
  assertValidModelForProvider,
  assertValidMonthlyTokenLimit,
  buildAiSecretContext,
  extractAiKeyHint,
  mapTenantAiConfigToDto,
  normalizeAndValidateBaseUrl,
  validateOptionalApiKey,
} from './ai-config-validation.js';
import { AiExecutionError } from './ai-provider.port.js';

export interface ResolvedAiCredentials {
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  baseUrl: string | null;
  apiKey: string;
  monthlyTokenLimit: number;
}

@Injectable()
export class AiConfigService {
  private readonly encryptionKey: Buffer;
  private readonly defaultProvider: AiProviderId;
  private readonly defaultModel: string;
  private readonly isProduction: boolean;
  private readonly allowLocalDevEgress: boolean;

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
    this.isProduction = this.configService.get('NODE_ENV', { infer: true }) === NodeEnv.Production;
    this.allowLocalDevEgress = this.configService.get('ALLOW_LOCAL_DEV_EGRESS', { infer: true });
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
        baseUrl: null,
        hasApiKey: false,
        apiKeyHint: null,
        monthlyTokenLimit: AI_DEFAULT_MONTHLY_TOKEN_LIMIT,
        autoReplyEnabled: false,
        version: 0,
        updatedByName: null,
        updatedAt: null,
      };
    }

    return mapTenantAiConfigToDto(row, role);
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
    const validatedModel = assertValidModelForProvider(input.provider, input.model);
    assertValidMonthlyTokenLimit(input.mode, input.monthlyTokenLimit);
    const trimmedKey = validateOptionalApiKey(input.apiKey);
    const validatedBaseUrl =
      input.provider === AiProviderId.OpenAiCompatible && input.mode === AiConfigMode.ByoKey
        ? normalizeAndValidateBaseUrl(input.baseUrl, {
            isProduction: this.isProduction,
            allowLocalDevEgress: this.allowLocalDevEgress,
          })
        : null;

    if (
      input.provider === AiProviderId.OpenAiCompatible &&
      input.mode === AiConfigMode.ByoKey &&
      !validatedBaseUrl
    ) {
      throw new BadRequestException({
        code: AuthErrorCode.ValidationError,
        message: 'A valid endpoint baseUrl is required for OpenAI-compatible providers',
      });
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
            buildAiSecretContext(tenantId),
          );
          apiKeyHint = extractAiKeyHint(trimmedKey);
          keyRotated = true;
        } else if (existing?.encryptedApiKey && !providerChanged) {
          encryptedApiKey = existing.encryptedApiKey;
          apiKeyHint = existing.apiKeyHint;
        } else if (input.provider !== AiProviderId.OpenAiCompatible) {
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
              model: validatedModel,
              baseUrl: validatedBaseUrl,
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
              model: validatedModel,
              baseUrl: validatedBaseUrl,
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
            hasBaseUrl: saved.baseUrl !== null,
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

      return mapTenantAiConfigToDto(saved);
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
      case AiProviderId.OpenAiCompatible:
        return this.configService.get('AI_OPENAI_COMPATIBLE_API_KEY', { infer: true });
      default: {
        const exhaustive: never = provider;
        throw new Error(`Unsupported AI provider: ${String(exhaustive)}`);
      }
    }
  }

  getManagedBaseUrl(provider: AiProviderId): string | null {
    if (provider !== AiProviderId.OpenAiCompatible) {
      return null;
    }
    const raw = this.configService.get('AI_OPENAI_COMPATIBLE_BASE_URL', { infer: true });
    return raw.length > 0 ? raw : null;
  }

  async resolveCredentialsForExecution(tenantId: string): Promise<ResolvedAiCredentials> {
    const row = await this.prisma.tenantAiConfig.findUnique({ where: { tenantId } });
    const mode: AiConfigMode = row?.mode ?? AiConfigMode.Managed;
    const provider: AiProviderId = row?.provider ?? this.defaultProvider;
    const model = row?.model ?? this.defaultModel;
    const monthlyTokenLimit = row?.monthlyTokenLimit ?? AI_DEFAULT_MONTHLY_TOKEN_LIMIT;

    if (mode === AiConfigMode.ByoKey) {
      const baseUrl = provider === AiProviderId.OpenAiCompatible ? (row?.baseUrl ?? null) : null;
      if (provider === AiProviderId.OpenAiCompatible && !baseUrl) {
        throw new AiExecutionError(
          AiUsageOutcome.ProviderNotConfigured,
          AuthErrorCode.AiProviderNotConfigured,
          'OpenAI-compatible endpoint base URL is missing',
        );
      }
      if (!row?.encryptedApiKey) {
        if (provider === AiProviderId.OpenAiCompatible) {
          return { mode, provider, model, baseUrl, apiKey: '', monthlyTokenLimit };
        }
        throw new AiExecutionError(
          AiUsageOutcome.ProviderNotConfigured,
          AuthErrorCode.AiProviderNotConfigured,
          'Workspace BYO-Key credentials are missing',
        );
      }
      const apiKey = decryptSecret(
        row.encryptedApiKey,
        this.encryptionKey,
        buildAiSecretContext(tenantId),
      );
      return { mode, provider, model, baseUrl, apiKey, monthlyTokenLimit };
    }

    const managedBaseUrl = this.getManagedBaseUrl(provider);
    const managedKey = this.getManagedApiKey(provider);
    if (provider === AiProviderId.OpenAiCompatible && !managedBaseUrl) {
      throw new AiExecutionError(
        AiUsageOutcome.ProviderNotConfigured,
        AuthErrorCode.AiProviderNotConfigured,
        'Platform managed OpenAI-compatible base URL is not configured',
      );
    }
    if (provider !== AiProviderId.OpenAiCompatible && managedKey.length === 0) {
      throw new AiExecutionError(
        AiUsageOutcome.ProviderNotConfigured,
        AuthErrorCode.AiProviderNotConfigured,
        `Platform managed credentials for ${provider} are not configured`,
      );
    }

    return {
      mode,
      provider,
      model,
      baseUrl: managedBaseUrl,
      apiKey: managedKey,
      monthlyTokenLimit,
    };
  }

  async resolveDraftOrSavedCredentialsForTest(
    tenantId: string,
    draft?: {
      mode?: AiConfigMode;
      provider?: AiProviderId;
      model?: string;
      baseUrl?: string | null;
      apiKey?: string;
    },
  ): Promise<{
    mode: AiConfigMode;
    provider: AiProviderId;
    model: string;
    baseUrl: string | null;
    apiKey: string | null;
  }> {
    const row = await this.prisma.tenantAiConfig.findUnique({ where: { tenantId } });
    const mode: AiConfigMode = draft?.mode ?? row?.mode ?? AiConfigMode.Managed;
    const provider: AiProviderId = draft?.provider ?? row?.provider ?? this.defaultProvider;
    const model = assertValidModelForProvider(
      provider,
      draft?.model ?? row?.model ?? this.defaultModel,
    );

    if (mode === AiConfigMode.ByoKey) {
      const candidateBaseUrl =
        provider === AiProviderId.OpenAiCompatible
          ? normalizeAndValidateBaseUrl(
              draft?.baseUrl !== undefined ? draft.baseUrl : row?.baseUrl,
              {
                isProduction: this.isProduction,
                allowLocalDevEgress: this.allowLocalDevEgress,
              },
            )
          : null;

      if (provider === AiProviderId.OpenAiCompatible && !candidateBaseUrl) {
        throw new BadRequestException({
          code: AuthErrorCode.ValidationError,
          message: 'Provide a valid endpoint baseUrl to test OpenAI-compatible mode',
        });
      }

      const trimmed = validateOptionalApiKey(draft?.apiKey);
      if (trimmed !== undefined) {
        return { mode, provider, model, baseUrl: candidateBaseUrl, apiKey: trimmed };
      }

      if (row?.encryptedApiKey && row.provider === provider) {
        const decrypted = decryptSecret(
          row.encryptedApiKey,
          this.encryptionKey,
          buildAiSecretContext(tenantId),
        );
        return { mode, provider, model, baseUrl: candidateBaseUrl, apiKey: decrypted };
      }

      if (provider === AiProviderId.OpenAiCompatible) {
        return { mode, provider, model, baseUrl: candidateBaseUrl, apiKey: '' };
      }

      throw new BadRequestException({
        code: AuthErrorCode.AiApiKeyRequired,
        message: 'Provide an API key to test BYO-Key mode',
      });
    }

    const managedBaseUrl = this.getManagedBaseUrl(provider);
    const managedKey = this.getManagedApiKey(provider);
    if (provider === AiProviderId.OpenAiCompatible && !managedBaseUrl) {
      throw new ServiceUnavailableException({
        code: AuthErrorCode.AiProviderNotConfigured,
        message: 'Platform managed OpenAI-compatible base URL is not configured',
      });
    }
    if (provider !== AiProviderId.OpenAiCompatible && managedKey.length === 0) {
      throw new ServiceUnavailableException({
        code: AuthErrorCode.AiProviderNotConfigured,
        message: `Platform managed credentials for ${provider} are not configured`,
      });
    }

    return { mode, provider, model, baseUrl: managedBaseUrl, apiKey: managedKey };
  }
}
