import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  it('applies safe defaults for local development', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      CORS_ORIGINS: [],
      DATABASE_URL: 'postgresql://repix:repix@localhost:5433/repix?schema=public',
      SESSION_COOKIE_NAME: 'repix_session',
      SESSION_TTL_DAYS: 30,
      PASSWORD_RESET_TTL_MINUTES: 60,
      WEB_APP_URL: 'http://localhost:5173',
    });
  });

  it('parses a comma-separated CORS origin list and custom session settings', () => {
    const env = validateEnv({
      CORS_ORIGINS: 'http://localhost:5173, https://app.repix.ai ',
      DATABASE_URL: 'postgres://user:pass@db.example.com:5432/repix',
      SESSION_COOKIE_NAME: 'custom_session',
      SESSION_TTL_DAYS: '14',
      PASSWORD_RESET_TTL_MINUTES: '30',
      WEB_APP_URL: 'https://app.repix.ai',
    });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://app.repix.ai']);
    expect(env.DATABASE_URL).toBe('postgres://user:pass@db.example.com:5432/repix');
    expect(env.SESSION_COOKIE_NAME).toBe('custom_session');
    expect(env.SESSION_TTL_DAYS).toBe(14);
    expect(env.PASSWORD_RESET_TTL_MINUTES).toBe(30);
    expect(env.WEB_APP_URL).toBe('https://app.repix.ai');
  });

  it('requires explicit DATABASE_URL in production', () => {
    expect(() => validateEnv({ NODE_ENV: 'production' })).toThrow(/DATABASE_URL must be a valid/);
  });

  it('fails fast on invalid values', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'staging',
        PORT: 'abc',
        DATABASE_URL: 'mysql://localhost/db',
        SESSION_TTL_DAYS: '0',
        PASSWORD_RESET_TTL_MINUTES: '500',
      }),
    ).toThrow(
      /NODE_ENV must be one of[\s\S]*PORT must be an integer[\s\S]*DATABASE_URL[\s\S]*SESSION_TTL_DAYS[\s\S]*PASSWORD_RESET_TTL_MINUTES/,
    );
  });
});
