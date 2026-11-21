import { NodeEnv } from '../../config/env.validation.js';
import { parseSentryDsn, SentryReporter } from './sentry-reporter.js';

describe('SentryReporter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('parses valid HTTPS Sentry DSNs and rejects malformed or non-HTTPS ones', () => {
    expect(parseSentryDsn('https://pubKey123@o42.ingest.sentry.io/987654')).toEqual({
      dsn: 'https://pubKey123@o42.ingest.sentry.io/987654',
      publicKey: 'pubKey123',
      envelopeUrl: 'https://o42.ingest.sentry.io/api/987654/envelope/',
    });
    expect(parseSentryDsn('http://pubKey123@o42.ingest.sentry.io/987654')).toBeNull();
    expect(parseSentryDsn('https://o42.ingest.sentry.io/not-numeric')).toBeNull();
    expect(parseSentryDsn('')).toBeNull();
  });

  it('disables reporting in NODE_ENV=test even when DSN is supplied', () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);

    const reporter = new SentryReporter(
      'https://pubKey123@o42.ingest.sentry.io/987654',
      NodeEnv.Test,
    );
    expect(reporter.isEnabled).toBe(false);
    reporter.reportException(new Error('Boom'), { path: '/api/v1/health' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('posts a sanitized Sentry envelope with query strings stripped', () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const reporter = new SentryReporter(
      'https://pubKey123@o42.ingest.sentry.io/987654',
      NodeEnv.Production,
    );
    expect(reporter.isEnabled).toBe(true);
    reporter.reportException(new Error('Database connection lost'), {
      requestId: 'req-42',
      method: 'POST',
      path: '/api/v1/auth/google/callback?code=super-secret-oauth-code',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstCall = fetchMock.mock.calls[0];
    expect(firstCall).toBeDefined();
    if (!firstCall) {
      throw new Error('Expected fetch call');
    }
    const [url, init] = firstCall;
    expect(url).toBe('https://o42.ingest.sentry.io/api/987654/envelope/');
    expect(init?.method).toBe('POST');
    expect(typeof init?.body).toBe('string');
    if (typeof init?.body !== 'string') {
      throw new Error('Expected envelope string body');
    }
    expect(init.body).toContain('Database connection lost');
    expect(init.body).toContain('/api/v1/auth/google/callback');
    expect(init.body).not.toContain('super-secret-oauth-code');
  });
});
