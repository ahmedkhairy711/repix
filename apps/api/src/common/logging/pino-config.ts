import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Writable } from 'node:stream';
import type { Params } from 'nestjs-pino';
import type { Options, StdSerializedResults } from 'pino-http';

export const REDACTED_LOG_PATHS: string[] = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-api-key"]',
  'req.headers["x-goog-api-key"]',
  'res.headers["set-cookie"]',
  'req.body.apiKey',
  '*.apiKey',
  '*.encryptedApiKey',
  '*.password',
  '*.newPassword',
  '*.token',
  '*.rawToken',
  '*.inviteUrl',
  '*.code',
  '*.state',
  '*.codeVerifier',
  '*.passwordHash',
  '*.tokenHash',
  '*.credentials',
  '*.ciphertext',
  '*.accessToken',
  '*.appSecret',
  '*.verifyToken',
  'req.query.code',
  'req.query.state',
  'req.query.token',
  'req.query.returnTo',
  'req.query.return_to',
];

const SENSITIVE_QUERY_KEYS = new Set([
  'code',
  'state',
  'token',
  'access_token',
  'id_token',
  'returnto',
  'return_to',
]);

export function sanitizeLoggedUrl(rawUrl: string | undefined): string {
  if (!rawUrl) {
    return '';
  }
  const queryStart = rawUrl.indexOf('?');
  if (queryStart === -1) {
    return rawUrl;
  }

  const pathname = rawUrl.slice(0, queryStart);
  const rawQuery = rawUrl.slice(queryStart + 1);
  const searchParams = new URLSearchParams(rawQuery);
  let mutated = false;

  for (const key of Array.from(searchParams.keys())) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
      searchParams.set(key, '[REDACTED]');
      mutated = true;
    }
  }

  if (!mutated) {
    return rawUrl;
  }

  return `${pathname}?${searchParams.toString()}`;
}

export type PinoLogLevel = 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';

export interface PinoConfigOptions {
  level: PinoLogLevel;
  stream?: Writable;
}

export function resolveRequestId(req: IncomingMessage, res: ServerResponse): string {
  const headerVal = req.headers['x-request-id'];
  const incoming =
    typeof headerVal === 'string' && headerVal.trim().length > 0 && headerVal.trim().length <= 64
      ? headerVal.trim()
      : null;
  const requestId = incoming ?? randomUUID();
  res.setHeader('X-Request-Id', requestId);
  return requestId;
}

export function createPinoLoggerParams(options: PinoConfigOptions): Params {
  const pinoOptions: Options = {
    level: options.level,
    genReqId: resolveRequestId,
    serializers: {
      req(serializedReq: StdSerializedResults['req']) {
        return {
          ...serializedReq,
          url: sanitizeLoggedUrl(serializedReq.url),
        };
      },
      res(serializedRes: StdSerializedResults['res']) {
        const locationHeader = serializedRes.headers.location;
        if (typeof locationHeader === 'string') {
          return {
            ...serializedRes,
            headers: {
              ...serializedRes.headers,
              location: sanitizeLoggedUrl(locationHeader),
            },
          };
        }
        return serializedRes;
      },
    },
    redact: {
      paths: REDACTED_LOG_PATHS,
      censor: '[REDACTED]',
    },
  };

  if (options.stream) {
    return {
      pinoHttp: [pinoOptions, options.stream],
    };
  }

  return {
    pinoHttp: pinoOptions,
  };
}
