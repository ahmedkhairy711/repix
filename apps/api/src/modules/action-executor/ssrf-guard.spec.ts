import {
  assertSafeEgressUrl,
  isBlockedIpAddress,
  SsrfBlockedError,
  validateTargetUrlStatic,
} from './ssrf-guard.js';

describe('ssrf-guard', () => {
  it.each([
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:169.254.169.254',
  ])('blocks private, loopback, link-local, or metadata IP %s', (ip) => {
    expect(isBlockedIpAddress(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '93.184.216.34', '2606:2800:220:1:248:1893:25c8:1946'])(
    'allows public IP %s',
    (ip) => {
      expect(isBlockedIpAddress(ip)).toBe(false);
    },
  );

  it('rejects non-HTTPS in production, localhost, metadata hostnames, and unallowlisted domains', () => {
    expect(() =>
      validateTargetUrlStatic('http://crm.acme.com/api', { requireHttps: true }),
    ).toThrow(SsrfBlockedError);
    expect(() => validateTargetUrlStatic('https://localhost/api', { requireHttps: true })).toThrow(
      SsrfBlockedError,
    );
    expect(() =>
      validateTargetUrlStatic('https://metadata.google.internal/computeMetadata', {
        requireHttps: true,
      }),
    ).toThrow(SsrfBlockedError);
    expect(() =>
      validateTargetUrlStatic('https://evil.com/api', {
        requireHttps: true,
        allowedDomains: ['crm.acme.com'],
      }),
    ).toThrow(SsrfBlockedError);
  });

  it('blocks DNS responses containing ANY private or metadata IP (DNS rebinding guard)', async () => {
    await expect(
      assertSafeEgressUrl('https://crm.acme.com/api/customers', {
        requireHttps: true,
        allowedDomains: ['crm.acme.com'],
        dnsResolver: () => Promise.resolve(['93.184.216.34', '169.254.169.254']),
      }),
    ).rejects.toThrow(SsrfBlockedError);

    const safe = await assertSafeEgressUrl('https://crm.acme.com/api/customers', {
      requireHttps: true,
      allowedDomains: ['crm.acme.com'],
      dnsResolver: () => Promise.resolve(['93.184.216.34']),
    });
    expect(safe.hostname).toBe('crm.acme.com');
  });
});
