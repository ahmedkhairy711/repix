import { createHash } from 'node:crypto';
import {
  generateOpaqueToken,
  generatePkcePair,
  hashOpaqueToken,
  hashPassword,
  sanitizeRelativeReturnTo,
  signOAuthStateCookie,
  verifyOAuthStateCookie,
  verifyPassword,
} from './crypto.util.js';

describe('crypto.util', () => {
  it('hashes and verifies a password with random per-call salts', async () => {
    const first = await hashPassword('Correct-Horse-Battery-1!');
    const second = await hashPassword('Correct-Horse-Battery-1!');

    expect(first).not.toBe(second);
    expect(first.startsWith('scrypt$16384$8$1$')).toBe(true);
    await expect(verifyPassword('Correct-Horse-Battery-1!', first)).resolves.toBe(true);
    await expect(verifyPassword('Wrong-Password-1!', first)).resolves.toBe(false);
  });

  it('rejects malformed stored password hashes safely', async () => {
    await expect(verifyPassword('anything', 'invalid-format')).resolves.toBe(false);
    await expect(verifyPassword('anything', 'scrypt$bad$8$1$abc$def')).resolves.toBe(false);
  });

  it('generates distinct opaque tokens and deterministic 64-char SHA-256 hex digests', () => {
    const tokenA = generateOpaqueToken();
    const tokenB = generateOpaqueToken();

    expect(tokenA).not.toBe(tokenB);
    expect(tokenA.length).toBeGreaterThanOrEqual(42);

    const digest = hashOpaqueToken(tokenA);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(hashOpaqueToken(tokenA)).toBe(digest);
    expect(hashOpaqueToken(tokenB)).not.toBe(digest);
  });

  it('generates RFC 7636 S256 PKCE verifier and matching challenge', () => {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    expect(codeVerifier.length).toBeGreaterThanOrEqual(42);
    const recomputed = createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
    expect(codeChallenge).toBe(recomputed);
  });

  it('signs and verifies OAuth state cookies in constant time and rejects tampered/expired payloads', () => {
    const secret = 'test-oauth-state-hmac-secret-32-bytes!';
    const state = generateOpaqueToken();
    const { codeVerifier } = generatePkcePair();
    const now = 1_700_000_000_000;

    const signed = signOAuthStateCookie(
      {
        state,
        codeVerifier,
        preferredLanguage: 'en',
        expiresAtMs: now + 600_000,
      },
      secret,
    );

    expect(verifyOAuthStateCookie(signed, state, secret, now)).toEqual({
      codeVerifier,
      preferredLanguage: 'en',
      returnTo: null,
    });

    const signedWithReturnTo = signOAuthStateCookie(
      {
        state,
        codeVerifier,
        preferredLanguage: 'ar',
        returnTo: '/invitations/accept?token=abc',
        expiresAtMs: now + 600_000,
      },
      secret,
    );
    expect(verifyOAuthStateCookie(signedWithReturnTo, state, secret, now)).toEqual({
      codeVerifier,
      preferredLanguage: 'ar',
      returnTo: '/invitations/accept?token=abc',
    });

    expect(sanitizeRelativeReturnTo('https://evil.example/steal')).toBeNull();
    expect(sanitizeRelativeReturnTo('//evil.example/steal')).toBeNull();
    expect(sanitizeRelativeReturnTo('/\\evil.example')).toBeNull();
    expect(sanitizeRelativeReturnTo('/invitations/accept?token=ok')).toBe(
      '/invitations/accept?token=ok',
    );

    // Wrong callback state rejected
    expect(verifyOAuthStateCookie(signed, 'wrong-state', secret, now)).toBeNull();
    // Wrong HMAC secret rejected
    expect(
      verifyOAuthStateCookie(signed, state, 'different-secret-key-32-bytes!!!', now),
    ).toBeNull();
    // Expired cookie rejected
    expect(verifyOAuthStateCookie(signed, state, secret, now + 600_001)).toBeNull();
    // Tampered cookie signature rejected
    expect(verifyOAuthStateCookie(`${signed}x`, state, secret, now)).toBeNull();
  });
});
