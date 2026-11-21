import {
  computePayloadHash,
  signConfirmationToken,
  verifyConfirmationToken,
} from './canonical-hash.js';

describe('canonical-hash', () => {
  const secret = 'repix-confirmation-secret-key-32b';

  it('produces identical SHA-256 hashes regardless of object key order', () => {
    const h1 = computePayloadHash({ b: 2, a: { y: 10, x: 5 } });
    const h2 = computePayloadHash({ a: { x: 5, y: 10 }, b: 2 });
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  it('validates untampered confirmation tokens and rejects tampered payloads or expired tokens', () => {
    const payloadHash = computePayloadHash({ customer_id: '402', discount_pct: 8 });
    const now = 1_763_636_400_000;
    const token = signConfirmationToken(
      {
        tenantId: 'tenant-1',
        executionId: 'exec-1',
        actorUserId: 'emp-482',
        payloadHash,
        expiresAtMs: now + 60_000,
      },
      secret,
    );

    expect(
      verifyConfirmationToken(
        token,
        {
          tenantId: 'tenant-1',
          executionId: 'exec-1',
          actorUserId: 'emp-482',
          payloadHash,
        },
        secret,
        now + 10_000,
      ),
    ).toEqual({ valid: true });

    // Tampered discount_pct from 8 to 80
    const tamperedHash = computePayloadHash({ customer_id: '402', discount_pct: 80 });
    expect(
      verifyConfirmationToken(
        token,
        {
          tenantId: 'tenant-1',
          executionId: 'exec-1',
          actorUserId: 'emp-482',
          payloadHash: tamperedHash,
        },
        secret,
        now + 10_000,
      ),
    ).toEqual({ valid: false, reason: 'invalid_signature' });

    // Expired token
    expect(
      verifyConfirmationToken(
        token,
        {
          tenantId: 'tenant-1',
          executionId: 'exec-1',
          actorUserId: 'emp-482',
          payloadHash,
        },
        secret,
        now + 61_000,
      ),
    ).toEqual({ valid: false, reason: 'expired' });
  });
});
