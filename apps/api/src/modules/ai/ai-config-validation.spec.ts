import { BadRequestException } from '@nestjs/common';
import { AiProviderId } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  assertValidModelForProvider,
  normalizeAndValidateBaseUrl,
} from './ai-config-validation.js';

describe('ai-config-validation (039-hybrid-solver-and-open-source-ai)', () => {
  it('accepts custom model tags for openai_compatible while keeping strict catalog checks for built-in providers', () => {
    expect(assertValidModelForProvider(AiProviderId.OpenAiCompatible, 'qwen2.5:14b')).toBe(
      'qwen2.5:14b',
    );
    expect(
      assertValidModelForProvider(AiProviderId.OpenAiCompatible, 'qwen/qwen-2.5-72b-instruct'),
    ).toBe('qwen/qwen-2.5-72b-instruct');

    expect(() => assertValidModelForProvider(AiProviderId.Gemini, 'qwen2.5:14b')).toThrow(
      BadRequestException,
    );
  });

  it('blocks SSRF metadata and non-HTTPS URLs in production', () => {
    expect(
      normalizeAndValidateBaseUrl('https://api.groq.com/openai/v1/', {
        isProduction: true,
        allowLocalDevEgress: false,
      }),
    ).toBe('https://api.groq.com/openai/v1');

    expect(() =>
      normalizeAndValidateBaseUrl('http://169.254.169.254/latest/meta-data', {
        isProduction: true,
        allowLocalDevEgress: false,
      }),
    ).toThrow(BadRequestException);

    expect(() =>
      normalizeAndValidateBaseUrl('http://localhost:11434/v1', {
        isProduction: true,
        allowLocalDevEgress: false,
      }),
    ).toThrow(BadRequestException);

    expect(
      normalizeAndValidateBaseUrl('http://localhost:11434/v1/', {
        isProduction: false,
        allowLocalDevEgress: true,
      }),
    ).toBe('http://localhost:11434/v1');
  });
});
