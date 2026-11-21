import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { NodeEnv } from '../../config/env.validation.js';

const SENTRY_TIMEOUT_MS = 3_000;

export interface ParsedSentryDsn {
  envelopeUrl: string;
  publicKey: string;
  dsn: string;
}

export interface ErrorReportContext {
  requestId?: string;
  method?: string;
  path?: string;
}

export function parseSentryDsn(rawDsn: string): ParsedSentryDsn | null {
  const trimmed = rawDsn.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (parsed.protocol !== 'https:' || !parsed.username || !/^\d+$/.test(projectId)) {
      return null;
    }
    return {
      dsn: trimmed,
      publicKey: parsed.username,
      envelopeUrl: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

function stripQueryString(rawPath: string | undefined): string | undefined {
  if (!rawPath) {
    return undefined;
  }
  const queryIdx = rawPath.indexOf('?');
  return queryIdx >= 0 ? rawPath.slice(0, queryIdx) : rawPath;
}

/**
 * Zero-dependency Sentry Envelope reporter for unhandled 5xx API exceptions.
 * Strips all query strings, cookies, headers, and request bodies so PII/secrets
 * never leave the API process.
 */
export class SentryReporter {
  private readonly logger = new Logger(SentryReporter.name);
  private readonly parsedDsn: ParsedSentryDsn | null;
  private readonly environment: NodeEnv;

  constructor(dsn: string, environment: NodeEnv) {
    this.environment = environment;
    this.parsedDsn = environment === NodeEnv.Test ? null : parseSentryDsn(dsn);
  }

  get isEnabled(): boolean {
    return this.parsedDsn !== null;
  }

  reportException(exception: unknown, context: ErrorReportContext = {}): void {
    const dsn = this.parsedDsn;
    if (!dsn) {
      return;
    }

    const eventId = randomBytes(16).toString('hex');
    const errorName = exception instanceof Error ? exception.name : 'UnhandledException';
    const errorMessage =
      exception instanceof Error ? exception.message : 'Unhandled server exception';
    const safePath = stripQueryString(context.path);

    const envelopeHeader = JSON.stringify({
      event_id: eventId,
      dsn: dsn.dsn,
      sent_at: new Date().toISOString(),
    });
    const itemHeader = JSON.stringify({ type: 'event' });
    const eventPayload = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      platform: 'node',
      level: 'error',
      environment: this.environment,
      exception: {
        values: [
          {
            type: errorName,
            value: errorMessage.slice(0, 500),
          },
        ],
      },
      tags: {
        ...(context.requestId ? { request_id: context.requestId } : {}),
        ...(context.method ? { http_method: context.method } : {}),
        ...(safePath ? { http_path: safePath } : {}),
      },
    });

    const body = `${envelopeHeader}\n${itemHeader}\n${eventPayload}`;

    void fetch(dsn.envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=repix-api/1.0, sentry_key=${dsn.publicKey}`,
      },
      body,
      signal: AbortSignal.timeout(SENTRY_TIMEOUT_MS),
    }).catch(() => {
      this.logger.warn('Failed to deliver unhandled exception envelope to Sentry');
    });
  }
}
