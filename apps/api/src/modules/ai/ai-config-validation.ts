import { BadRequestException } from '@nestjs/common';
import {
  AI_API_KEY_MAX_LENGTH,
  AI_API_KEY_MIN_LENGTH,
  AI_BASE_URL_MAX_LENGTH,
  AI_BYO_MAX_MONTHLY_TOKEN_LIMIT,
  AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT,
  AiConfigMode,
  AiProviderId,
  AuthErrorCode,
  TenantRole,
  type WorkspaceAiConfigDto,
  isValidAiModelForProvider,
} from '@repix/contracts';
import { SsrfBlockedError, validateTargetUrlStatic } from '../action-executor/ssrf-guard.js';

export function buildAiSecretContext(tenantId: string): string {
  return `tenant:${tenantId}:ai-config`;
}

export function extractAiKeyHint(rawKey: string): string {
  return rawKey.slice(-4);
}

export function mapTenantAiConfigToDto(
  row: {
    mode: AiConfigMode;
    provider: AiProviderId;
    model: string;
    baseUrl: string | null;
    encryptedApiKey: string | null;
    apiKeyHint: string | null;
    monthlyTokenLimit: number;
    autoReplyEnabled: boolean;
    version: number;
    updatedAt: Date;
    updatedByUser: { fullName: string } | null;
  },
  role?: TenantRole,
): WorkspaceAiConfigDto {
  const canSee = role === undefined || role === TenantRole.Owner || role === TenantRole.Admin;
  return {
    mode: row.mode,
    provider: row.provider,
    model: row.model,
    baseUrl: canSee ? row.baseUrl : null,
    hasApiKey: canSee ? row.encryptedApiKey !== null : false,
    apiKeyHint: canSee ? row.apiKeyHint : null,
    monthlyTokenLimit: row.monthlyTokenLimit,
    autoReplyEnabled: row.autoReplyEnabled,
    version: row.version,
    updatedByName: row.updatedByUser?.fullName ?? null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function assertValidModelForProvider(provider: AiProviderId, model: string): string {
  const trimmed = model.trim();
  if (!isValidAiModelForProvider(provider, trimmed)) {
    throw new BadRequestException({
      code: AuthErrorCode.AiModelProviderMismatch,
      message: 'Selected model does not belong to the chosen AI provider',
    });
  }
  return trimmed;
}

export function assertValidMonthlyTokenLimit(mode: AiConfigMode, monthlyTokenLimit: number): void {
  const maxLimit =
    mode === AiConfigMode.ByoKey
      ? AI_BYO_MAX_MONTHLY_TOKEN_LIMIT
      : AI_MANAGED_MAX_MONTHLY_TOKEN_LIMIT;
  if (
    !Number.isInteger(monthlyTokenLimit) ||
    monthlyTokenLimit < 1 ||
    monthlyTokenLimit > maxLimit
  ) {
    throw new BadRequestException({
      code: AuthErrorCode.ValidationError,
      message: `monthlyTokenLimit must be an integer between 1 and ${String(maxLimit)}`,
    });
  }
}

export function validateOptionalApiKey(rawKey: string | undefined): string | undefined {
  if (rawKey === undefined) {
    return undefined;
  }
  const trimmed = rawKey.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  if (trimmed.length < AI_API_KEY_MIN_LENGTH || trimmed.length > AI_API_KEY_MAX_LENGTH) {
    throw new BadRequestException({
      code: AuthErrorCode.ValidationError,
      message: `apiKey length must be between ${String(AI_API_KEY_MIN_LENGTH)} and ${String(AI_API_KEY_MAX_LENGTH)} characters`,
    });
  }
  return trimmed;
}

export function normalizeAndValidateBaseUrl(
  rawUrl: string | null | undefined,
  options: { isProduction: boolean; allowLocalDevEgress: boolean },
): string | null {
  const trimmed = (rawUrl ?? '').trim().replace(/\/+$/, '');
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed.length > AI_BASE_URL_MAX_LENGTH) {
    throw new BadRequestException({
      code: AuthErrorCode.ValidationError,
      message: `baseUrl must not exceed ${String(AI_BASE_URL_MAX_LENGTH)} characters`,
    });
  }
  try {
    validateTargetUrlStatic(trimmed, {
      requireHttps: options.isProduction,
      allowLocalLoopback: !options.isProduction && options.allowLocalDevEgress,
    });
  } catch (err: unknown) {
    throw new BadRequestException({
      code: AuthErrorCode.ValidationError,
      message: err instanceof SsrfBlockedError ? err.message : 'Invalid AI provider base URL',
    });
  }
  return trimmed;
}
