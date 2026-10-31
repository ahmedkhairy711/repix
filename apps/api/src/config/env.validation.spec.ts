import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  it('applies safe defaults for local development', () => {
    expect(validateEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      CORS_ORIGINS: [],
    });
  });

  it('parses a comma-separated CORS origin list', () => {
    const env = validateEnv({ CORS_ORIGINS: 'http://localhost:5173, https://app.repix.ai ' });
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://app.repix.ai']);
  });

  it('fails fast on invalid values', () => {
    expect(() => validateEnv({ NODE_ENV: 'staging', PORT: 'abc' })).toThrow(
      /NODE_ENV must be one of[\s\S]*PORT must be an integer/,
    );
  });
});
