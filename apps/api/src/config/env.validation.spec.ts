import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  it('applies safe defaults for local development', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      CORS_ORIGINS: [],
      DATABASE_URL: 'postgresql://repix:repix@localhost:5433/repix?schema=public',
      DATABASE_CA_CERT: '',
      SESSION_COOKIE_NAME: 'repix_session',
      SESSION_COOKIE_SAME_SITE: 'lax',
      SESSION_COOKIE_DOMAIN: '',
      SESSION_TTL_DAYS: 30,
      TRUST_PROXY: false,
      WEB_APP_URL: 'http://localhost:5173',
      OAUTH_STATE_SECRET: 'repix-local-dev-oauth-state-secret-key-2026',
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      GOOGLE_CALLBACK_URL: 'http://localhost:3000/api/v1/auth/google/callback',
      CREDENTIALS_ENCRYPTION_KEY: Buffer.from('repix-local-dev-credentials-key!').toString(
        'base64',
      ),
      REDIS_URL: 'redis://localhost:6379',
      META_APP_SECRET: '',
      META_WEBHOOK_VERIFY_TOKEN: '',
      META_GRAPH_API_VERSION: 'v25.0',
      AI_DEFAULT_PROVIDER: 'gemini',
      AI_DEFAULT_MODEL: 'gemini-3.5-flash-lite',
      AI_REQUEST_TIMEOUT_MS: 30_000,
      AI_GEMINI_API_KEY: '',
      AI_OPENAI_API_KEY: '',
      AI_ANTHROPIC_API_KEY: '',
      AI_OPENAI_COMPATIBLE_BASE_URL: '',
      AI_OPENAI_COMPATIBLE_API_KEY: '',
      AI_FALLBACK_PROVIDER: '',
      AI_FALLBACK_MODEL: '',
      ALLOW_LOCAL_DEV_EGRESS: false,
      RESEND_API_KEY: '',
      MAIL_FROM: 'Repix <no-reply@repix.ai>',
      RESEND_API_URL: 'https://api.resend.com/emails',
      SENTRY_DSN: '',
      PLATFORM_ADMIN_EMAILS: [],
      DEFAULT_TRIAL_DAYS: 30,
    });
  });

  it('parses a comma-separated CORS origin list and custom Google OAuth settings', () => {
    const env = validateEnv({
      CORS_ORIGINS: 'http://localhost:5173, https://app.repix.ai ',
      DATABASE_URL: 'postgres://user:pass@db.example.com:5432/repix',
      SESSION_COOKIE_NAME: 'custom_session',
      SESSION_TTL_DAYS: '14',
      WEB_APP_URL: 'https://app.repix.ai',
      OAUTH_STATE_SECRET: '0123456789abcdef0123456789abcdef',
      GOOGLE_CLIENT_ID: 'client-id.apps.googleusercontent.com',
      GOOGLE_CLIENT_SECRET: 'client-secret-xyz',
      GOOGLE_CALLBACK_URL: 'https://api.repix.ai/api/v1/auth/google/callback',
    });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://app.repix.ai']);
    expect(env.DATABASE_URL).toBe('postgres://user:pass@db.example.com:5432/repix');
    expect(env.SESSION_COOKIE_NAME).toBe('custom_session');
    expect(env.SESSION_TTL_DAYS).toBe(14);
    expect(env.WEB_APP_URL).toBe('https://app.repix.ai');
    expect(env.GOOGLE_CLIENT_ID).toBe('client-id.apps.googleusercontent.com');
    expect(env.GOOGLE_CALLBACK_URL).toBe('https://api.repix.ai/api/v1/auth/google/callback');
  });

  it('requires explicit DATABASE_URL, OAUTH_STATE_SECRET, and Google credentials in production', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL[\s\S]*OAUTH_STATE_SECRET[\s\S]*GOOGLE_CLIENT_ID[\s\S]*GOOGLE_CLIENT_SECRET[\s\S]*GOOGLE_CALLBACK_URL/,
    );
  });

  it('requires a valid credentials key in production and rejects a wrong-sized key', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(/CREDENTIALS_ENCRYPTION_KEY/);
    expect(() => validateEnv({ CREDENTIALS_ENCRYPTION_KEY: 'c2hvcnQ=' })).toThrow(
      /CREDENTIALS_ENCRYPTION_KEY/,
    );
    const key = Buffer.alloc(32, 7).toString('base64');
    expect(validateEnv({ CREDENTIALS_ENCRYPTION_KEY: key }).CREDENTIALS_ENCRYPTION_KEY).toBe(key);
  });

  it('requires a redis URL in production and rejects other schemes', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(/REDIS_URL/);
    expect(() => validateEnv({ REDIS_URL: 'http://localhost:6379' })).toThrow(/REDIS_URL/);
  });

  it('requires the Meta secret and verify token together and checks the API version', () => {
    expect(() => validateEnv({ META_APP_SECRET: 'secret' })).toThrow(/META_WEBHOOK_VERIFY_TOKEN/);
    expect(() => validateEnv({ META_GRAPH_API_VERSION: '25' })).toThrow(/META_GRAPH_API_VERSION/);
    const env = validateEnv({ META_APP_SECRET: 'secret', META_WEBHOOK_VERIFY_TOKEN: 'verify' });
    expect(env.META_APP_SECRET).toBe('secret');
  });

  it('validates AI provider defaults and timeout bounds', () => {
    expect(() => validateEnv({ AI_DEFAULT_PROVIDER: 'unknown' })).toThrow(/AI_DEFAULT_PROVIDER/);
    expect(() =>
      validateEnv({ AI_DEFAULT_PROVIDER: 'gemini', AI_DEFAULT_MODEL: 'gpt-4.1' }),
    ).toThrow(/AI_DEFAULT_MODEL/);
    expect(() => validateEnv({ AI_REQUEST_TIMEOUT_MS: '1000' })).toThrow(/AI_REQUEST_TIMEOUT_MS/);
    const env = validateEnv({
      AI_DEFAULT_PROVIDER: 'openai',
      AI_DEFAULT_MODEL: 'gpt-4.1-mini',
      AI_REQUEST_TIMEOUT_MS: '45000',
      AI_OPENAI_API_KEY: 'sk-test-key',
    });
    expect(env.AI_DEFAULT_PROVIDER).toBe('openai');
    expect(env.AI_DEFAULT_MODEL).toBe('gpt-4.1-mini');
    expect(env.AI_REQUEST_TIMEOUT_MS).toBe(45_000);
    expect(env.AI_OPENAI_API_KEY).toBe('sk-test-key');

    expect(() => validateEnv({ AI_FALLBACK_PROVIDER: 'invalid' })).toThrow(/AI_FALLBACK_PROVIDER/);
    expect(() =>
      validateEnv({ AI_FALLBACK_PROVIDER: 'gemini', AI_FALLBACK_MODEL: 'gpt-4.1' }),
    ).toThrow(/AI_FALLBACK_MODEL/);
    const withFallback = validateEnv({
      AI_FALLBACK_PROVIDER: 'gemini',
      AI_FALLBACK_MODEL: 'gemini-3.5-flash-lite',
    });
    expect(withFallback.AI_FALLBACK_PROVIDER).toBe('gemini');
    expect(withFallback.AI_FALLBACK_MODEL).toBe('gemini-3.5-flash-lite');
  });

  it('allows ALLOW_LOCAL_DEV_EGRESS only outside production and hard-rejects it in production', () => {
    expect(validateEnv({ ALLOW_LOCAL_DEV_EGRESS: 'true' }).ALLOW_LOCAL_DEV_EGRESS).toBe(true);
    expect(() => validateEnv({ NODE_ENV: 'production', ALLOW_LOCAL_DEV_EGRESS: 'true' })).toThrow(
      /ALLOW_LOCAL_DEV_EGRESS/,
    );
  });

  it('validates transactional mail settings and requires HTTPS Resend URL in production', () => {
    expect(() => validateEnv({ MAIL_FROM: 'invalid-sender' })).toThrow(/MAIL_FROM/);
    expect(() => validateEnv({ RESEND_API_URL: 'ftp://api.resend.com/emails' })).toThrow(
      /RESEND_API_URL/,
    );
    expect(() =>
      validateEnv({ NODE_ENV: 'production', RESEND_API_URL: 'http://api.resend.com/emails' }),
    ).toThrow(/RESEND_API_URL must start with https:\/\//);

    const env = validateEnv({
      RESEND_API_KEY: 're_live_example',
      MAIL_FROM: 'Repix Team <hello@repix.ai>',
      RESEND_API_URL: 'https://api.resend.com/emails',
    });
    expect(env.RESEND_API_KEY).toBe('re_live_example');
    expect(env.MAIL_FROM).toBe('Repix Team <hello@repix.ai>');
  });

  it('validates cross-origin cookie, trust proxy, and Sentry DSN settings', () => {
    expect(() => validateEnv({ SESSION_COOKIE_SAME_SITE: 'strict' })).toThrow(
      /SESSION_COOKIE_SAME_SITE/,
    );
    expect(() => validateEnv({ SESSION_COOKIE_SAME_SITE: 'none' })).toThrow(
      /SESSION_COOKIE_SAME_SITE=none requires NODE_ENV=production/,
    );
    expect(() => validateEnv({ SESSION_COOKIE_DOMAIN: 'https://repix.ai' })).toThrow(
      /SESSION_COOKIE_DOMAIN/,
    );
    expect(() => validateEnv({ SENTRY_DSN: 'http://key@sentry.io/123' })).toThrow(/SENTRY_DSN/);
    expect(() => validateEnv({ DATABASE_CA_CERT: 'not-a-cert' })).toThrow(/DATABASE_CA_CERT/);

    const samplePemBase64 = Buffer.from(
      '-----BEGIN CERTIFICATE-----\nMIIBIjAN\n-----END CERTIFICATE-----',
      'utf8',
    ).toString('base64');

    const env = validateEnv({
      TRUST_PROXY: 'true',
      SESSION_COOKIE_DOMAIN: '.repix.ai',
      SENTRY_DSN: 'https://abc123@o1.ingest.sentry.io/456789',
      DATABASE_CA_CERT: samplePemBase64,
    });
    expect(env.TRUST_PROXY).toBe(true);
    expect(env.SESSION_COOKIE_DOMAIN).toBe('.repix.ai');
    expect(env.SENTRY_DSN).toBe('https://abc123@o1.ingest.sentry.io/456789');
    expect(env.DATABASE_CA_CERT).toBe(samplePemBase64);
  });

  it('fails fast on invalid values', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'staging',
        PORT: 'abc',
        DATABASE_URL: 'mysql://localhost/db',
        SESSION_TTL_DAYS: '0',
        OAUTH_STATE_SECRET: 'too-short',
        GOOGLE_CALLBACK_URL: 'ftp://invalid',
      }),
    ).toThrow(
      /NODE_ENV must be one of[\s\S]*PORT must be an integer[\s\S]*DATABASE_URL[\s\S]*SESSION_TTL_DAYS[\s\S]*OAUTH_STATE_SECRET[\s\S]*GOOGLE_CALLBACK_URL/,
    );
  });
});
