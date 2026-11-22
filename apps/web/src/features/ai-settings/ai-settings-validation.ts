import { AI_API_KEY_MIN_LENGTH, AiConfigMode, AiProviderId } from '@repix/contracts';
import type { WorkspaceAiConfigDto } from '@repix/contracts';
import type { MessageKey } from '@/lib/i18n/messages';

export type AiSettingsFieldKey = 'model' | 'baseUrl' | 'apiKey' | 'monthlyLimit';
export type AiSettingsFieldErrors = Partial<Record<AiSettingsFieldKey, MessageKey>>;

export interface AiSettingsDraftInput {
  mode: AiConfigMode;
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  apiKeyInput: string;
  monthlyLimitInput: string;
  autoReplyEnabled: boolean;
}

export interface ValidateAiSettingsOptions {
  savedConfig: WorkspaceAiConfigDto;
  maxLimit: number;
  checkMonthlyLimit: boolean;
}

export interface ValidateAiSettingsResult {
  ok: boolean;
  fieldErrors: AiSettingsFieldErrors;
  parsedLimit: number;
}

export function isHostedOpenSourceEndpoint(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('api.groq.com') ||
    lower.includes('openrouter.ai') ||
    lower.includes('api.deepseek.com') ||
    lower.includes('api.together.xyz')
  );
}

export function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname);
    }
    if (parsed.protocol === 'http:') {
      return Boolean(parsed.hostname);
    }
    return false;
  } catch {
    return false;
  }
}

export function validateAiSettingsForm(
  draft: AiSettingsDraftInput,
  options: ValidateAiSettingsOptions,
): ValidateAiSettingsResult {
  const fieldErrors: AiSettingsFieldErrors = {};
  const trimmedModel = draft.model.trim();
  const trimmedBaseUrl = draft.baseUrl.trim();
  const trimmedKey = draft.apiKeyInput.trim();
  const isCustomByo =
    draft.mode === AiConfigMode.ByoKey && draft.provider === AiProviderId.OpenAiCompatible;

  if (trimmedModel.length === 0 || /\s/.test(trimmedModel)) {
    fieldErrors.model = 'aiErrorModelRequired';
  }

  if (isCustomByo) {
    if (trimmedBaseUrl.length === 0) {
      fieldErrors.baseUrl = 'aiErrorInvalidBaseUrl';
    } else if (!isValidHttpUrl(trimmedBaseUrl)) {
      fieldErrors.baseUrl = 'aiErrorBaseUrlProtocol';
    }
  }

  if (draft.mode === AiConfigMode.ByoKey) {
    const hasKeyForCurrentProvider =
      options.savedConfig.hasApiKey && options.savedConfig.provider === draft.provider;
    const requiresHostedKey =
      isCustomByo && isHostedOpenSourceEndpoint(trimmedBaseUrl) && !hasKeyForCurrentProvider;
    const requiresCommercialKey = !isCustomByo && !hasKeyForCurrentProvider;

    if (trimmedKey.length > 0 && /\s/.test(trimmedKey)) {
      fieldErrors.apiKey = 'aiErrorApiKeySpaces';
    } else if (trimmedKey.length > 0 && trimmedKey.length < AI_API_KEY_MIN_LENGTH) {
      fieldErrors.apiKey = 'aiErrorApiKeyTooShort';
    } else if (requiresHostedKey && trimmedKey.length < AI_API_KEY_MIN_LENGTH) {
      fieldErrors.apiKey = 'aiErrorCloudKeyRequired';
    } else if (requiresCommercialKey && trimmedKey.length < AI_API_KEY_MIN_LENGTH) {
      fieldErrors.apiKey = 'aiErrorApiKeyRequired';
    }
  }

  const parsedLimit = Number(draft.monthlyLimitInput);
  if (
    options.checkMonthlyLimit &&
    (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > options.maxLimit)
  ) {
    fieldErrors.monthlyLimit = 'aiErrorInvalidLimit';
  }

  return {
    ok: Object.keys(fieldErrors).length === 0,
    fieldErrors,
    parsedLimit,
  };
}

export function hasAiSettingsChanges(
  draft: AiSettingsDraftInput,
  saved: WorkspaceAiConfigDto | null,
): boolean {
  if (!saved) {
    return false;
  }
  const savedBaseUrl = (saved.baseUrl ?? '').trim();
  const draftBaseUrl =
    draft.mode === AiConfigMode.ByoKey && draft.provider === AiProviderId.OpenAiCompatible
      ? draft.baseUrl.trim()
      : savedBaseUrl;

  return (
    draft.mode !== saved.mode ||
    draft.provider !== saved.provider ||
    draft.model.trim() !== saved.model.trim() ||
    draftBaseUrl !== savedBaseUrl ||
    draft.apiKeyInput.trim().length > 0 ||
    draft.monthlyLimitInput.trim() !== String(saved.monthlyTokenLimit) ||
    draft.autoReplyEnabled !== saved.autoReplyEnabled
  );
}

export interface MonthlyLimitPreset {
  value: number;
  label: string;
}

const ALL_LIMIT_PRESETS: readonly MonthlyLimitPreset[] = [
  { value: 250_000, label: '250K' },
  { value: 500_000, label: '500K' },
  { value: 1_000_000, label: '1M' },
  { value: 5_000_000, label: '5M' },
  { value: 20_000_000, label: '20M' },
];

export function getMonthlyLimitPresets(maxLimit: number): readonly MonthlyLimitPreset[] {
  return ALL_LIMIT_PRESETS.filter((preset) => preset.value <= maxLimit);
}
