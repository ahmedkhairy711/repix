import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const FORMAT_VERSION = 'v1';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

/** Raised for any undecryptable value. Carries no secret material. */
export class SecretBoxError extends Error {
  constructor() {
    super('Secret could not be decrypted');
    this.name = 'SecretBoxError';
  }
}

export function decodeSecretBoxKey(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, 'base64');
  if (key.length !== KEY_BYTES) {
    throw new RangeError('Secret box key must be 32 bytes');
  }
  return key;
}

/**
 * Encrypt with AES-256-GCM. `context` is authenticated but not stored, so the
 * value only decrypts for the same context.
 * Format: `v1.<iv>.<tag>.<data>` (base64url).
 */
export function encryptSecret(plaintext: string, key: Buffer, context: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(context, 'utf8'));
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [
    FORMAT_VERSION,
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    data.toString('base64url'),
  ].join('.');
}

export function decryptSecret(sealed: string, key: Buffer, context: string): string {
  const [version, ivPart, tagPart, dataPart, ...rest] = sealed.split('.');
  if (
    version !== FORMAT_VERSION ||
    ivPart === undefined ||
    tagPart === undefined ||
    dataPart === undefined ||
    rest.length > 0
  ) {
    throw new SecretBoxError();
  }

  const iv = Buffer.from(ivPart, 'base64url');
  const tag = Buffer.from(tagPart, 'base64url');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new SecretBoxError();
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(context, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new SecretBoxError();
  }
}
