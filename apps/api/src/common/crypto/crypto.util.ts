import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 64;
const TOKEN_BYTES = 32;

function deriveKey(
  password: string,
  salt: Buffer,
  n: number,
  r: number,
  p: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_BYTES,
      { N: n, r, p, maxmem: 128 * n * r * 2 },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

/**
 * Hash a plaintext password using memory-hard `node:crypto.scrypt`.
 * Format: `scrypt$N$r$p$<salt-base64url>$<hash-base64url>`
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derivedKey = await deriveKey(password, salt, SCRYPT_N, SCRYPT_R, SCRYPT_P);
  return [
    'scrypt',
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt.toString('base64url'),
    derivedKey.toString('base64url'),
  ].join('$');
}

/**
 * Verify a candidate password against a stored `scrypt` Modular Crypt hash
 * using constant-time buffer comparison.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') {
    return false;
  }

  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const saltPart = parts[4];
  const hashPart = parts[5];

  if (
    !Number.isInteger(n) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    !saltPart ||
    !hashPart
  ) {
    return false;
  }

  const salt = Buffer.from(saltPart, 'base64url');
  const expectedKey = Buffer.from(hashPart, 'base64url');
  if (expectedKey.length !== KEY_BYTES) {
    return false;
  }

  const actualKey = await deriveKey(password, salt, n, r, p);
  return timingSafeEqual(actualKey, expectedKey);
}

let cachedDummyHashPromise: Promise<string> | null = null;

/**
 * Perform equivalent `scrypt` work when a sign-in targets a non-existent or
 * suspended email so response latency does not leak account existence (`FR-004`).
 */
export async function verifyAgainstDummyPassword(password: string): Promise<void> {
  if (!cachedDummyHashPromise) {
    cachedDummyHashPromise = hashPassword('repix-dummy-password-baseline-not-valid');
  }
  const dummyHash = await cachedDummyHashPromise;
  await verifyPassword(password, dummyHash);
}

/** Generate a 32-byte cryptographically random URL-safe token (`session` / `reset`). */
export function generateOpaqueToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** Compute hex-encoded SHA-256 digest (64 chars) of an opaque token for DB storage. */
export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}
