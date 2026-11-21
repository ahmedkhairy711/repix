import { AiUsageOutcome } from '@repix/contracts';
import { AiExecutionError } from './ai-provider.port.js';

function readNumericStatus(err: unknown): number | null {
  if (!err || typeof err !== 'object') {
    return null;
  }
  if ('statusCode' in err && typeof err.statusCode === 'number') {
    return err.statusCode;
  }
  if ('status' in err && typeof err.status === 'number') {
    return err.status;
  }
  if ('cause' in err) {
    return readNumericStatus(err.cause);
  }
  return null;
}

function readNameAndMessage(err: unknown): { name: string; message: string } {
  if (err instanceof Error) {
    return { name: err.name, message: err.message };
  }
  if (err && typeof err === 'object') {
    return {
      name: 'name' in err && typeof err.name === 'string' ? err.name : '',
      message: 'message' in err && typeof err.message === 'string' ? err.message : '',
    };
  }
  return { name: '', message: '' };
}

/**
 * Normalizes arbitrary vendor SDK or transport exceptions into a safe,
 * secret-free `AiExecutionError`. Raw messages that might echo keys or
 * headers are intentionally replaced with fixed descriptions.
 */
export function normalizeAiError(err: unknown): AiExecutionError {
  if (err instanceof AiExecutionError) {
    return err;
  }

  const status = readNumericStatus(err);
  const { name, message } = readNameAndMessage(err);
  const lowerMessage = message.toLowerCase();

  if (
    name === 'AbortError' ||
    name === 'TimeoutError' ||
    lowerMessage.includes('timed out') ||
    lowerMessage.includes('timeout')
  ) {
    return new AiExecutionError(
      AiUsageOutcome.Timeout,
      'AI_TIMEOUT',
      'AI provider request timed out',
    );
  }

  if (
    status === 401 ||
    status === 403 ||
    lowerMessage.includes('api key not valid') ||
    lowerMessage.includes('invalid api key') ||
    lowerMessage.includes('incorrect api key') ||
    lowerMessage.includes('authentication')
  ) {
    return new AiExecutionError(
      AiUsageOutcome.AuthError,
      'AI_AUTH_ERROR',
      'AI provider rejected the configured credentials',
    );
  }

  if (status === 429 || lowerMessage.includes('rate limit') || lowerMessage.includes('quota')) {
    return new AiExecutionError(
      AiUsageOutcome.RateLimited,
      'AI_RATE_LIMITED',
      'AI provider rate limit reached',
    );
  }

  if (status === 400 || status === 422) {
    return new AiExecutionError(
      AiUsageOutcome.InvalidRequest,
      'AI_INVALID_REQUEST',
      'AI provider rejected the request parameters',
    );
  }

  return new AiExecutionError(
    AiUsageOutcome.ProviderError,
    'AI_PROVIDER_ERROR',
    'AI provider request failed',
  );
}
