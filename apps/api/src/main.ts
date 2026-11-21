import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { NodeEnv } from './config/env.validation.js';
import type { Env } from './config/env.validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true });
  app.enableShutdownHooks();
  const logger = app.get(Logger);
  app.useLogger(logger);

  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const nodeEnv = config.get('NODE_ENV', { infer: true });

  configureApp(app, config.get('CORS_ORIGINS', { infer: true }), {
    enableOpenApi: nodeEnv !== NodeEnv.Production,
    sessionCookieName: config.get('SESSION_COOKIE_NAME', { infer: true }),
    trustProxy: config.get('TRUST_PROXY', { infer: true }),
    sentryDsn: config.get('SENTRY_DSN', { infer: true }),
    nodeEnv,
  });

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  logger.log(`Repix API listening on http://localhost:${port}/api/v1`, 'Bootstrap');
}

await bootstrap();
