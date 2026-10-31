import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { Env } from './config/env.validation.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  configureApp(app, config.get('CORS_ORIGINS', { infer: true }));

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  Logger.log(`Repix API listening on http://localhost:${port}/api/v1`, 'Bootstrap');
}

await bootstrap();
