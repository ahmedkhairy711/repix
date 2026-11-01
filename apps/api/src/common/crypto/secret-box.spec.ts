import { decodeSecretBoxKey, decryptSecret, encryptSecret, SecretBoxError } from './secret-box.js';

const key = Buffer.alloc(32, 1);
const context = 'tenant-a:channel-a';
const secret = 'test-secret-value';

describe('secret-box', () => {
  it('round-trips and uses a fresh IV per write', () => {
    const first = encryptSecret(secret, key, context);
    const second = encryptSecret(secret, key, context);

    expect(first).not.toBe(second);
    expect(first).not.toContain(secret);
    expect(decryptSecret(first, key, context)).toBe(secret);
  });

  it('rejects another context, another key, and tampered data', () => {
    const sealed = encryptSecret(secret, key, context);
    const parts = sealed.split('.');
    const data = parts[3] ?? '';
    const flipped = `${data.startsWith('A') ? 'B' : 'A'}${data.slice(1)}`;

    expect(() => decryptSecret(sealed, key, 'tenant-b:channel-a')).toThrow(SecretBoxError);
    expect(() => decryptSecret(sealed, Buffer.alloc(32, 2), context)).toThrow(SecretBoxError);
    expect(() =>
      decryptSecret([parts[0], parts[1], parts[2], flipped].join('.'), key, context),
    ).toThrow(SecretBoxError);
  });

  it('rejects malformed values without exposing them', () => {
    for (const malformed of ['', 'plain', 'v2.a.b.c', 'v1.a.b.c', 'v1.a.b.c.d']) {
      expect(() => decryptSecret(malformed, key, context)).toThrow('Secret could not be decrypted');
    }
  });

  it('rejects a wrong-sized key', () => {
    expect(() => decodeSecretBoxKey('c2hvcnQ=')).toThrow(RangeError);
    expect(decodeSecretBoxKey(key.toString('base64'))).toEqual(key);
  });
});
