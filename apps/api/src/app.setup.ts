import type { INestApplication } from '@nestjs/common';
import { VersioningType } from '@nestjs/common';

/**
 * Global HTTP conventions shared by `main.ts` and e2e tests so tests exercise
 * the exact same routing as production.
 *
 * Routes are served under `/api/v{n}/...` (e.g. `GET /api/v1/health`).
 */
export function configureApp(app: INestApplication, corsOrigins: string[]): void {
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableCors({ origin: corsOrigins, credentials: true });
  app.enableShutdownHooks();
}
