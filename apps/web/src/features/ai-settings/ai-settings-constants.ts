import { AuthErrorCode, type AiProviderId } from '@repix/contracts';
import { ApiClientError } from '@/lib/api-client';
import type { MessageKey } from '@/lib/i18n/messages';

export const AI_PROVIDER_LABELS: Record<AiProviderId, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
  openai_compatible: 'Open-Source / Custom (Groq, Ollama, vLLM)',
};

export interface OpenSourceAiPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
}

export const OPEN_SOURCE_AI_PRESETS: readonly OpenSourceAiPreset[] = [
  {
    id: 'groq-120b',
    label: 'Groq Free (GPT-OSS 120B)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
  },
  {
    id: 'groq-20b',
    label: 'Groq Ultra-Fast (GPT-OSS 20B)',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-20b',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (Qwen 2.5 72B)',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'qwen/qwen-2.5-72b-instruct',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek V3',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    id: 'ollama',
    label: 'Ollama / vLLM (Self-Hosted)',
    baseUrl: 'http://localhost:11434/v1',
    model: 'qwen2.5:14b',
  },
];

export function mapSaveErrorKey(error: unknown): MessageKey {
  if (error instanceof ApiClientError) {
    switch (error.code) {
      case AuthErrorCode.AiConfigVersionConflict:
        return 'aiErrorVersionConflict';
      case AuthErrorCode.AiApiKeyRequired:
        return 'aiErrorApiKeyRequired';
      case AuthErrorCode.AiModelProviderMismatch:
        return 'aiErrorModelMismatch';
      case AuthErrorCode.AiProviderNotConfigured:
        return 'aiErrorProviderNotConfigured';
      case AuthErrorCode.RateLimited:
        return 'aiErrorRateLimited';
      default:
        return 'aiErrorSaveFailed';
    }
  }
  return 'aiErrorSaveFailed';
}
