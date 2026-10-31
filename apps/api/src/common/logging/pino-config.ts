import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Writable } from 'node:stream';
import type { Params } from 'nestjs-pino';
import type { Options } from 'pino-http';

export const REDACTED_LOG_PATHS: string[] = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.token',
  '*.passwordHash',
  '*.tokenHash',
  'req.body.password',
  'req.body.newPassword',
  'req.body.token',
];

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
