import { AiUsageOutcome } from '@repix/contracts';
import { normalizeAiError } from './ai-error-normalizer.js';
import { AiExecutionError } from './ai-provider.port.js';

describe('normalizeAiError', () => {
  it('passes through an existing AiExecutionError unchanged', () => {
    const existing = new AiExecutionError(
      AiUsageOutcome.QuotaExceeded,
      'AI_QUOTA_EXCEEDED',
      'Monthly token quota exceeded',
    );
    expect(normalizeAiError(existing)).toBe(existing);
  });

  it('maps 401/403 and invalid key messages to auth_error without echoing secrets', () => {
    const err = Object.assign(new Error('Invalid API key: sk-secret-123456789'), {
      statusCode: 401,
    });
    const normalized = normalizeAiError(err);
    expect(normalized.outcome).toBe(AiUsageOutcome.AuthError);
    expect(normalized.errorCode).toBe('AI_AUTH_ERROR');
    expect(normalized.message).not.toContain('sk-secret-123456789');
  });

  it('maps 429 errors to rate_limited', () => {
    const normalized = normalizeAiError({ status: 429, message: 'Too many requests' });
    expect(normalized.outcome).toBe(AiUsageOutcome.RateLimited);
    expect(normalized.errorCode).toBe('AI_RATE_LIMITED');
  });

  it('maps AbortError and TimeoutError to timeout', () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'TimeoutError';
    const normalized = normalizeAiError(abortErr);
    expect(normalized.outcome).toBe(AiUsageOutcome.Timeout);
    expect(normalized.errorCode).toBe('AI_TIMEOUT');
  });

  it('maps 400/422 to invalid_request and unknown errors to provider_error without leaking raw messages', () => {
    expect(normalizeAiError({ statusCode: 400 }).outcome).toBe(AiUsageOutcome.InvalidRequest);
    const unknown = normalizeAiError(new Error('Internal secret token=xyz987'));
    expect(unknown.outcome).toBe(AiUsageOutcome.ProviderError);
    expect(unknown.message).not.toContain('xyz987');
  });
});
