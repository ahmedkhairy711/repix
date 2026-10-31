import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  verifyAgainstDummyPassword,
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

  it('runs dummy verification without throwing', async () => {
    await expect(verifyAgainstDummyPassword('probe-password')).resolves.toBeUndefined();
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
});
