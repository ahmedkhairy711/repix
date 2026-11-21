import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ValidationError } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { AuthErrorCode } from '@repix/contracts';
import type { ApiErrorBody } from '@repix/contracts';
import type { Request, Response } from 'express';
import type { SentryReporter } from '../logging/sentry-reporter.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidationDetails(value: unknown): value is Record<string, string[]> {
  if (!isRecord(value)) {
    return false;
  }
  return Object.values(value).every(
    (entry) => Array.isArray(entry) && entry.every((item) => typeof item === 'string'),
  );
}

function collectValidationDetails(
  errors: ValidationError[],
  prefix = '',
  target: Record<string, string[]> = {},
): Record<string, string[]> {
  for (const err of errors) {
    const fieldPath = prefix ? `${prefix}.${err.property}` : err.property;
    if (err.constraints) {
      const constraintMessages = Object.values(err.constraints);
      if (constraintMessages.length > 0) {
        target[fieldPath] = constraintMessages;
      }
    }
    if (err.children && err.children.length > 0) {
      collectValidationDetails(err.children, fieldPath, target);
    }
  }
  return target;
}

export function buildValidationException(errors: ValidationError[]): BadRequestException {
  const details = collectValidationDetails(errors);
  return new BadRequestException({
    code: AuthErrorCode.ValidationError,
    message: 'Request validation failed.',
    details,
  });
}

function extractRequestId(req: Request, res: Response): string | undefined {
  const resHeader = res.getHeader('X-Request-Id');
  if (typeof resHeader === 'string' && resHeader.length > 0) {
    return resHeader;
  }
  if (typeof req.id === 'string' && req.id.length > 0) {
    return req.id;
  }
  const reqHeader = req.headers['x-request-id'];
  if (typeof reqHeader === 'string' && reqHeader.length > 0) {
    return reqHeader;
  }
  return undefined;
}

function defaultCodeForStatus(status: number): string {
  switch (status) {
    case 400:
      return AuthErrorCode.ValidationError;
    case 401:
      return AuthErrorCode.Unauthenticated;
    case 403:
      return AuthErrorCode.TenantAccessDenied;
    case 429:
      return AuthErrorCode.RateLimited;
    default:
      return `HTTP_${status}`;
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  constructor(private readonly sentryReporter?: SentryReporter) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const requestId = extractRequestId(req, res);

    if (exception instanceof ThrottlerException) {
      const body: ApiErrorBody = {
        code: AuthErrorCode.RateLimited,
        message: 'Too many requests. Please wait a moment and try again.',
        ...(requestId ? { requestId } : {}),
      };
      res.status(HttpStatus.TOO_MANY_REQUESTS).json(body);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();

      if (isRecord(rawResponse)) {
        const code =
          typeof rawResponse.code === 'string' ? rawResponse.code : defaultCodeForStatus(status);
        const message =
          typeof rawResponse.message === 'string'
            ? rawResponse.message
            : Array.isArray(rawResponse.message)
              ? rawResponse.message.join('; ')
              : exception.message;
        const details = isValidationDetails(rawResponse.details) ? rawResponse.details : undefined;

        const body: ApiErrorBody = {
          code,
          message,
          ...(details ? { details } : {}),
          ...(requestId ? { requestId } : {}),
        };
        res.status(status).json(body);
        return;
      }

      const body: ApiErrorBody = {
        code: defaultCodeForStatus(status),
        message: typeof rawResponse === 'string' ? rawResponse : exception.message,
        ...(requestId ? { requestId } : {}),
      };
      res.status(status).json(body);
      return;
    }

    this.logger.error(
      exception instanceof Error ? exception.message : 'Unhandled server exception',
      exception instanceof Error ? exception.stack : undefined,
    );
    this.sentryReporter?.reportException(exception, {
      requestId,
      method: req.method,
      path: req.path,
    });

    const body: ApiErrorBody = {
      code: AuthErrorCode.InternalError,
      message: 'An unexpected error occurred.',
      ...(requestId ? { requestId } : {}),
    };
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
  }
}
