import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import {
  ApiExceptionFilter,
  buildValidationException,
} from './common/filters/api-exception.filter.js';
import { SentryReporter } from './common/logging/sentry-reporter.js';
import { NodeEnv } from './config/env.validation.js';

export interface ConfigureAppOptions {
  enableOpenApi?: boolean;
  sessionCookieName?: string;
  trustProxy?: boolean;
  sentryDsn?: string;
  nodeEnv?: NodeEnv;
}

interface ExpressConfigurable {
  set(setting: string, val: unknown): unknown;
  disable?(setting: string): unknown;
}

function hasExpressSet(value: unknown): value is ExpressConfigurable {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    'set' in value &&
    typeof value.set === 'function'
  );
}

interface SecurityHeaderResponse {
  setHeader(name: string, value: string): unknown;
  removeHeader(name: string): unknown;
}

/**
 * Global HTTP conventions shared by `main.ts` and e2e tests so tests exercise
 * the exact same routing, validation, cookies, and error envelopes as production.
 *
 * Routes are served under `/api/v{n}/...` (e.g. `GET /api/v1/health`).
 */
export function configureApp(
  app: INestApplication,
  corsOrigins: string[],
  options: ConfigureAppOptions = {},
): void {
  const httpInstance: unknown = app.getHttpAdapter().getInstance();
  if (hasExpressSet(httpInstance)) {
    httpInstance.disable?.('x-powered-by');
    if (options.trustProxy) {
      httpInstance.set('trust proxy', 1);
    }
  }
  app.use((_req: unknown, res: SecurityHeaderResponse, next: () => void) => {
    res.removeHeader('X-Powered-By');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.use(cookieParser());
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    allowedHeaders: ['Accept', 'Content-Type', 'X-Repix-Client', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: buildValidationException,
    }),
  );
  const sentryReporter = new SentryReporter(
    options.sentryDsn ?? '',
    options.nodeEnv ?? NodeEnv.Development,
  );
  app.useGlobalFilters(new ApiExceptionFilter(sentryReporter));

  if (options.enableOpenApi) {
    const cookieName = options.sessionCookieName ?? 'repix_session';
    const openApiConfig = new DocumentBuilder()
      .setTitle('Repix API')
      .setDescription('Multi-tenant customer conversations, grounded AI, and workspace API')
      .setVersion('1.0.0')
      .addCookieAuth(cookieName, {
        type: 'apiKey',
        in: 'cookie',
        name: cookieName,
      })
      .addApiKey(
        {
          type: 'apiKey',
          in: 'header',
          name: 'X-Repix-Client',
          description: 'Set to `web` on mutating requests',
        },
        'csrf-header',
      )
      .build();
    const document = SwaggerModule.createDocument(app, openApiConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  app.enableShutdownHooks();
}
