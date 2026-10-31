/**
 * Environment validation. The app refuses to boot with an invalid config
 * (fail fast — constitution §II Security & Privacy by Default).
 *
 * Secrets MUST come from the environment / secret manager, never from Git.
 * See apps/api/.env.example for the full list.
 */

export const NodeEnv = {
  Development: 'development',
  Test: 'test',
  Production: 'production',
} as const;
export type NodeEnv = (typeof NodeEnv)[keyof typeof NodeEnv];

const DEFAULT_DEV_DATABASE_URL = 'postgresql://repix:repix@localhost:5433/repix?schema=public';
const DEFAULT_DEV_OAUTH_STATE_SECRET = 'repix-local-dev-oauth-state-secret-key-2026';
const DEFAULT_DEV_GOOGLE_CALLBACK_URL = 'http://localhost:3000/api/v1/auth/google/callback';

export interface Env {
  NODE_ENV: NodeEnv;
  PORT: number;
  /** Comma-separated list of allowed browser origins. */
  CORS_ORIGINS: string[];
  DATABASE_URL: string;
  SESSION_COOKIE_NAME: string;
  SESSION_TTL_DAYS: number;
  WEB_APP_URL: string;
  OAUTH_STATE_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_CALLBACK_URL: string;
}

function parseNodeEnv(value: unknown): NodeEnv | null {
  const candidate = typeof value === 'string' ? value : NodeEnv.Development;
  switch (candidate) {
    case NodeEnv.Development:
    case NodeEnv.Test:
    case NodeEnv.Production:
      return candidate;
    default:
      return null;
  }
}

function isPostgresUrl(value: string): boolean {
  return value.startsWith('postgresql://') || value.startsWith('postgres://');
}

function isHttpUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://');
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const errors: string[] = [];

  const nodeEnv = parseNodeEnv(raw.NODE_ENV);
  if (nodeEnv === null) {
    errors.push(`NODE_ENV must be one of: ${Object.values(NodeEnv).join(', ')}`);
  }

  const isProd = nodeEnv === NodeEnv.Production;

  const port = Number(raw.PORT ?? 3000);
  if (!Number.isInteger(port) || port <= 0 || port > 65_535) {
    errors.push('PORT must be an integer between 1 and 65535');
  }

  const corsRaw = typeof raw.CORS_ORIGINS === 'string' ? raw.CORS_ORIGINS : '';
  const corsOrigins = corsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const defaultDbUrl = isProd ? '' : DEFAULT_DEV_DATABASE_URL;
  const databaseUrl =
    typeof raw.DATABASE_URL === 'string' && raw.DATABASE_URL.trim().length > 0
      ? raw.DATABASE_URL.trim()
      : defaultDbUrl;
  if (!isPostgresUrl(databaseUrl)) {
    errors.push('DATABASE_URL must be a valid postgres:// or postgresql:// connection string');
  }

  const sessionCookieName =
    typeof raw.SESSION_COOKIE_NAME === 'string' && raw.SESSION_COOKIE_NAME.trim().length > 0
      ? raw.SESSION_COOKIE_NAME.trim()
      : 'repix_session';

  const sessionTtlDays = Number(raw.SESSION_TTL_DAYS ?? 30);
  if (!Number.isInteger(sessionTtlDays) || sessionTtlDays < 1 || sessionTtlDays > 90) {
    errors.push('SESSION_TTL_DAYS must be an integer between 1 and 90');
  }

  const webAppUrl =
    typeof raw.WEB_APP_URL === 'string' && raw.WEB_APP_URL.trim().length > 0
      ? raw.WEB_APP_URL.trim()
      : 'http://localhost:5173';
  if (!isHttpUrl(webAppUrl)) {
    errors.push('WEB_APP_URL must start with http:// or https://');
  }

  const defaultStateSecret = isProd ? '' : DEFAULT_DEV_OAUTH_STATE_SECRET;
  const oauthStateSecret =
    typeof raw.OAUTH_STATE_SECRET === 'string' && raw.OAUTH_STATE_SECRET.trim().length > 0
      ? raw.OAUTH_STATE_SECRET.trim()
      : defaultStateSecret;
  if (oauthStateSecret.length < 32) {
    errors.push('OAUTH_STATE_SECRET must be at least 32 characters');
  }

  const googleClientId =
    typeof raw.GOOGLE_CLIENT_ID === 'string' ? raw.GOOGLE_CLIENT_ID.trim() : '';
  const googleClientSecret =
    typeof raw.GOOGLE_CLIENT_SECRET === 'string' ? raw.GOOGLE_CLIENT_SECRET.trim() : '';

  if (isProd && googleClientId.length === 0) {
    errors.push('GOOGLE_CLIENT_ID is required in production');
  }
  if (isProd && googleClientSecret.length === 0) {
    errors.push('GOOGLE_CLIENT_SECRET is required in production');
  }

  const defaultCallbackUrl = isProd ? '' : DEFAULT_DEV_GOOGLE_CALLBACK_URL;
  const googleCallbackUrl =
    typeof raw.GOOGLE_CALLBACK_URL === 'string' && raw.GOOGLE_CALLBACK_URL.trim().length > 0
      ? raw.GOOGLE_CALLBACK_URL.trim()
      : defaultCallbackUrl;
  if (!isHttpUrl(googleCallbackUrl)) {
    errors.push('GOOGLE_CALLBACK_URL must start with http:// or https://');
  }

  if (errors.length > 0 || nodeEnv === null) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    CORS_ORIGINS: corsOrigins,
    DATABASE_URL: databaseUrl,
    SESSION_COOKIE_NAME: sessionCookieName,
    SESSION_TTL_DAYS: sessionTtlDays,
    WEB_APP_URL: webAppUrl,
    OAUTH_STATE_SECRET: oauthStateSecret,
    GOOGLE_CLIENT_ID: googleClientId,
    GOOGLE_CLIENT_SECRET: googleClientSecret,
    GOOGLE_CALLBACK_URL: googleCallbackUrl,
  };
}
