import {
  AI_DEFAULT_MODEL,
  AI_DEFAULT_PROVIDER,
  AiProviderId,
  isValidAiModelForProvider,
} from '@repix/contracts';
import { decodeDatabaseCaCert } from '../common/prisma/prisma-ssl.util.js';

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

export const SessionCookieSameSite = {
  Lax: 'lax',
  None: 'none',
} as const;
export type SessionCookieSameSite =
  (typeof SessionCookieSameSite)[keyof typeof SessionCookieSameSite];

const DEFAULT_DEV_DATABASE_URL = 'postgresql://repix:repix@localhost:5433/repix?schema=public';
const DEFAULT_DEV_OAUTH_STATE_SECRET = 'repix-local-dev-oauth-state-secret-key-2026';
const DEFAULT_DEV_GOOGLE_CALLBACK_URL = 'http://localhost:3000/api/v1/auth/google/callback';
const DEFAULT_DEV_CREDENTIALS_ENCRYPTION_KEY = Buffer.from(
  'repix-local-dev-credentials-key!',
  'utf8',
).toString('base64');
const CREDENTIALS_KEY_BYTES = 32;
const DEFAULT_DEV_REDIS_URL = 'redis://localhost:6379';
const DEFAULT_META_GRAPH_API_VERSION = 'v25.0';
const DEFAULT_MAIL_FROM = 'Repix <no-reply@repix.ai>';
const DEFAULT_RESEND_API_URL = 'https://api.resend.com/emails';

export interface Env {
  NODE_ENV: NodeEnv;
  PORT: number;
  /** Comma-separated list of allowed browser origins. */
  CORS_ORIGINS: string[];
  DATABASE_URL: string;
  /** Optional managed Postgres CA cert (e.g. Aiven ca.pem) as PEM, \\n-escaped PEM, or base64. */
  DATABASE_CA_CERT: string;
  SESSION_COOKIE_NAME: string;
  SESSION_COOKIE_SAME_SITE: SessionCookieSameSite;
  SESSION_COOKIE_DOMAIN: string;
  SESSION_TTL_DAYS: number;
  TRUST_PROXY: boolean;
  WEB_APP_URL: string;
  OAUTH_STATE_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_CALLBACK_URL: string;
  /** Base64-encoded 32-byte AES key for channel credentials. */
  CREDENTIALS_ENCRYPTION_KEY: string;
  REDIS_URL: string;
  /** Empty disables the Meta providers. */
  META_APP_SECRET: string;
  META_WEBHOOK_VERIFY_TOKEN: string;
  META_GRAPH_API_VERSION: string;
  AI_DEFAULT_PROVIDER: AiProviderId;
  AI_DEFAULT_MODEL: string;
  AI_REQUEST_TIMEOUT_MS: number;
  AI_GEMINI_API_KEY: string;
  AI_OPENAI_API_KEY: string;
  AI_ANTHROPIC_API_KEY: string;
  AI_OPENAI_COMPATIBLE_BASE_URL: string;
  AI_OPENAI_COMPATIBLE_API_KEY: string;
  AI_FALLBACK_PROVIDER: AiProviderId | '';
  AI_FALLBACK_MODEL: string;
  /** Dev/test-only opt-in to allow loopback (`localhost` / `127.0.0.1`) external systems. Hard-forbidden in production. */
  ALLOW_LOCAL_DEV_EGRESS: boolean;
  /** Empty falls back to LogOutboxMailSender; non-empty enables Resend outside NODE_ENV=test. */
  RESEND_API_KEY: string;
  MAIL_FROM: string;
  RESEND_API_URL: string;
  /** Optional Sentry DSN for unhandled 5xx error reporting. */
  SENTRY_DSN: string;
}

function parseAiProvider(value: unknown): AiProviderId | null {
  const candidate =
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : AI_DEFAULT_PROVIDER;
  switch (candidate) {
    case AiProviderId.Gemini:
    case AiProviderId.OpenAi:
    case AiProviderId.Anthropic:
    case AiProviderId.OpenAiCompatible:
      return candidate;
    default:
      return null;
  }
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

function parseBooleanFlag(value: unknown): boolean {
  return value === true || (typeof value === 'string' && value.trim().toLowerCase() === 'true');
}

function parseSessionCookieSameSite(value: unknown): SessionCookieSameSite | null {
  const candidate =
    typeof value === 'string' && value.trim().length > 0
      ? value.trim().toLowerCase()
      : SessionCookieSameSite.Lax;
  switch (candidate) {
    case SessionCookieSameSite.Lax:
    case SessionCookieSameSite.None:
      return candidate;
    default:
      return null;
  }
}

function isValidSentryDsn(value: string): boolean {
  try {
    const parsed = new URL(value);
    const projectId = parsed.pathname.replace(/^\/+/, '');
    return parsed.protocol === 'https:' && parsed.username.length > 0 && /^\d+$/.test(projectId);
  } catch {
    return false;
  }
}

function isPostgresUrl(value: string): boolean {
  return value.startsWith('postgresql://') || value.startsWith('postgres://');
}

function isHttpUrl(value: string): boolean {
  return value.startsWith('http://') || value.startsWith('https://');
}

function isBase64Key(value: string): boolean {
  return (
    /^[A-Za-z0-9+/]+={0,2}$/.test(value) &&
    Buffer.from(value, 'base64').length === CREDENTIALS_KEY_BYTES
  );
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

  const databaseCaCert =
    typeof raw.DATABASE_CA_CERT === 'string' ? raw.DATABASE_CA_CERT.trim() : '';
  if (databaseCaCert.length > 0 && decodeDatabaseCaCert(databaseCaCert) === null) {
    errors.push('DATABASE_CA_CERT must be a valid PEM or base64-encoded X.509 certificate');
  }

  const sessionCookieName =
    typeof raw.SESSION_COOKIE_NAME === 'string' && raw.SESSION_COOKIE_NAME.trim().length > 0
      ? raw.SESSION_COOKIE_NAME.trim()
      : 'repix_session';

  const sessionCookieSameSite = parseSessionCookieSameSite(raw.SESSION_COOKIE_SAME_SITE);
  if (sessionCookieSameSite === null) {
    errors.push('SESSION_COOKIE_SAME_SITE must be either lax or none');
  } else if (sessionCookieSameSite === SessionCookieSameSite.None && !isProd) {
    errors.push('SESSION_COOKIE_SAME_SITE=none requires NODE_ENV=production (HTTPS)');
  }

  const sessionCookieDomain =
    typeof raw.SESSION_COOKIE_DOMAIN === 'string' ? raw.SESSION_COOKIE_DOMAIN.trim() : '';
  if (
    sessionCookieDomain.length > 0 &&
    (/[\s/]/.test(sessionCookieDomain) || sessionCookieDomain.includes(':'))
  ) {
    errors.push('SESSION_COOKIE_DOMAIN must be a bare hostname such as .repix.ai');
  }

  const sessionTtlDays = Number(raw.SESSION_TTL_DAYS ?? 30);
  if (!Number.isInteger(sessionTtlDays) || sessionTtlDays < 1 || sessionTtlDays > 90) {
    errors.push('SESSION_TTL_DAYS must be an integer between 1 and 90');
  }

  const trustProxy = parseBooleanFlag(raw.TRUST_PROXY);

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

  const defaultCredentialsKey = isProd ? '' : DEFAULT_DEV_CREDENTIALS_ENCRYPTION_KEY;
  const credentialsEncryptionKey =
    typeof raw.CREDENTIALS_ENCRYPTION_KEY === 'string' &&
    raw.CREDENTIALS_ENCRYPTION_KEY.trim().length > 0
      ? raw.CREDENTIALS_ENCRYPTION_KEY.trim()
      : defaultCredentialsKey;
  if (!isBase64Key(credentialsEncryptionKey)) {
    errors.push('CREDENTIALS_ENCRYPTION_KEY must be a base64-encoded 32-byte key');
  }

  const defaultRedisUrl = isProd ? '' : DEFAULT_DEV_REDIS_URL;
  const redisUrl =
    typeof raw.REDIS_URL === 'string' && raw.REDIS_URL.trim().length > 0
      ? raw.REDIS_URL.trim()
      : defaultRedisUrl;
  if (!redisUrl.startsWith('redis://') && !redisUrl.startsWith('rediss://')) {
    errors.push('REDIS_URL must start with redis:// or rediss://');
  }

  const metaAppSecret = typeof raw.META_APP_SECRET === 'string' ? raw.META_APP_SECRET.trim() : '';
  const metaVerifyToken =
    typeof raw.META_WEBHOOK_VERIFY_TOKEN === 'string' ? raw.META_WEBHOOK_VERIFY_TOKEN.trim() : '';
  if (metaAppSecret.length > 0 !== metaVerifyToken.length > 0) {
    errors.push('META_APP_SECRET and META_WEBHOOK_VERIFY_TOKEN must be set together');
  }
  const metaGraphApiVersion =
    typeof raw.META_GRAPH_API_VERSION === 'string' && raw.META_GRAPH_API_VERSION.trim().length > 0
      ? raw.META_GRAPH_API_VERSION.trim()
      : DEFAULT_META_GRAPH_API_VERSION;
  if (!/^v\d+\.\d+$/.test(metaGraphApiVersion)) {
    errors.push('META_GRAPH_API_VERSION must look like v25.0');
  }

  const aiDefaultProvider = parseAiProvider(raw.AI_DEFAULT_PROVIDER);
  if (aiDefaultProvider === null) {
    errors.push(`AI_DEFAULT_PROVIDER must be one of: ${Object.values(AiProviderId).join(', ')}`);
  }

  const aiDefaultModel =
    typeof raw.AI_DEFAULT_MODEL === 'string' && raw.AI_DEFAULT_MODEL.trim().length > 0
      ? raw.AI_DEFAULT_MODEL.trim()
      : AI_DEFAULT_MODEL;
  if (aiDefaultProvider !== null && !isValidAiModelForProvider(aiDefaultProvider, aiDefaultModel)) {
    errors.push(
      `AI_DEFAULT_MODEL (${aiDefaultModel}) is not a supported model for provider ${aiDefaultProvider}`,
    );
  }

  const aiRequestTimeoutMs = Number(raw.AI_REQUEST_TIMEOUT_MS ?? 30_000);
  if (
    !Number.isInteger(aiRequestTimeoutMs) ||
    aiRequestTimeoutMs < 5_000 ||
    aiRequestTimeoutMs > 120_000
  ) {
    errors.push('AI_REQUEST_TIMEOUT_MS must be an integer between 5000 and 120000');
  }

  const aiGeminiApiKey =
    typeof raw.AI_GEMINI_API_KEY === 'string' ? raw.AI_GEMINI_API_KEY.trim() : '';
  const aiOpenAiApiKey =
    typeof raw.AI_OPENAI_API_KEY === 'string' ? raw.AI_OPENAI_API_KEY.trim() : '';
  const aiAnthropicApiKey =
    typeof raw.AI_ANTHROPIC_API_KEY === 'string' ? raw.AI_ANTHROPIC_API_KEY.trim() : '';
  const aiOpenAiCompatibleBaseUrl =
    typeof raw.AI_OPENAI_COMPATIBLE_BASE_URL === 'string'
      ? raw.AI_OPENAI_COMPATIBLE_BASE_URL.trim().replace(/\/+$/, '')
      : '';
  if (aiOpenAiCompatibleBaseUrl.length > 0 && !isHttpUrl(aiOpenAiCompatibleBaseUrl)) {
    errors.push('AI_OPENAI_COMPATIBLE_BASE_URL must start with http:// or https://');
  }
  const aiOpenAiCompatibleApiKey =
    typeof raw.AI_OPENAI_COMPATIBLE_API_KEY === 'string'
      ? raw.AI_OPENAI_COMPATIBLE_API_KEY.trim()
      : '';

  const rawFallbackProvider =
    typeof raw.AI_FALLBACK_PROVIDER === 'string' ? raw.AI_FALLBACK_PROVIDER.trim() : '';
  const aiFallbackProvider: AiProviderId | '' =
    rawFallbackProvider.length === 0 ? '' : (parseAiProvider(rawFallbackProvider) ?? '');
  if (rawFallbackProvider.length > 0 && parseAiProvider(rawFallbackProvider) === null) {
    errors.push(`AI_FALLBACK_PROVIDER must be one of: ${Object.values(AiProviderId).join(', ')}`);
  }
  const aiFallbackModel =
    typeof raw.AI_FALLBACK_MODEL === 'string' ? raw.AI_FALLBACK_MODEL.trim() : '';
  if (
    aiFallbackProvider !== '' &&
    aiFallbackModel.length > 0 &&
    !isValidAiModelForProvider(aiFallbackProvider, aiFallbackModel)
  ) {
    errors.push(
      `AI_FALLBACK_MODEL (${aiFallbackModel}) is not a supported model for provider ${aiFallbackProvider}`,
    );
  }

  const allowLocalDevEgress = parseBooleanFlag(raw.ALLOW_LOCAL_DEV_EGRESS);
  if (isProd && allowLocalDevEgress) {
    errors.push('ALLOW_LOCAL_DEV_EGRESS cannot be enabled in production');
  }

  const resendApiKey = typeof raw.RESEND_API_KEY === 'string' ? raw.RESEND_API_KEY.trim() : '';
  const mailFrom =
    typeof raw.MAIL_FROM === 'string' && raw.MAIL_FROM.trim().length > 0
      ? raw.MAIL_FROM.trim()
      : DEFAULT_MAIL_FROM;
  if (!mailFrom.includes('@')) {
    errors.push('MAIL_FROM must contain a valid sender email address');
  }
  const resendApiUrl =
    typeof raw.RESEND_API_URL === 'string' && raw.RESEND_API_URL.trim().length > 0
      ? raw.RESEND_API_URL.trim()
      : DEFAULT_RESEND_API_URL;
  if (isProd && !resendApiUrl.startsWith('https://')) {
    errors.push('RESEND_API_URL must start with https:// in production');
  } else if (!isHttpUrl(resendApiUrl)) {
    errors.push('RESEND_API_URL must start with http:// or https://');
  }

  const sentryDsn = typeof raw.SENTRY_DSN === 'string' ? raw.SENTRY_DSN.trim() : '';
  if (sentryDsn.length > 0 && !isValidSentryDsn(sentryDsn)) {
    errors.push('SENTRY_DSN must be a valid https://<key>@<host>/<projectId> Sentry DSN');
  }

  if (
    errors.length > 0 ||
    nodeEnv === null ||
    aiDefaultProvider === null ||
    sessionCookieSameSite === null
  ) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: port,
    CORS_ORIGINS: corsOrigins,
    DATABASE_URL: databaseUrl,
    DATABASE_CA_CERT: databaseCaCert,
    SESSION_COOKIE_NAME: sessionCookieName,
    SESSION_COOKIE_SAME_SITE: sessionCookieSameSite,
    SESSION_COOKIE_DOMAIN: sessionCookieDomain,
    SESSION_TTL_DAYS: sessionTtlDays,
    TRUST_PROXY: trustProxy,
    WEB_APP_URL: webAppUrl,
    OAUTH_STATE_SECRET: oauthStateSecret,
    GOOGLE_CLIENT_ID: googleClientId,
    GOOGLE_CLIENT_SECRET: googleClientSecret,
    GOOGLE_CALLBACK_URL: googleCallbackUrl,
    CREDENTIALS_ENCRYPTION_KEY: credentialsEncryptionKey,
    REDIS_URL: redisUrl,
    META_APP_SECRET: metaAppSecret,
    META_WEBHOOK_VERIFY_TOKEN: metaVerifyToken,
    META_GRAPH_API_VERSION: metaGraphApiVersion,
    AI_DEFAULT_PROVIDER: aiDefaultProvider,
    AI_DEFAULT_MODEL: aiDefaultModel,
    AI_REQUEST_TIMEOUT_MS: aiRequestTimeoutMs,
    AI_GEMINI_API_KEY: aiGeminiApiKey,
    AI_OPENAI_API_KEY: aiOpenAiApiKey,
    AI_ANTHROPIC_API_KEY: aiAnthropicApiKey,
    AI_OPENAI_COMPATIBLE_BASE_URL: aiOpenAiCompatibleBaseUrl,
    AI_OPENAI_COMPATIBLE_API_KEY: aiOpenAiCompatibleApiKey,
    AI_FALLBACK_PROVIDER: aiFallbackProvider,
    AI_FALLBACK_MODEL: aiFallbackModel,
    ALLOW_LOCAL_DEV_EGRESS: allowLocalDevEgress,
    RESEND_API_KEY: resendApiKey,
    MAIL_FROM: mailFrom,
    RESEND_API_URL: resendApiUrl,
    SENTRY_DSN: sentryDsn,
  };
}
