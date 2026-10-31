import {
  createHash,
  createHmac,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import { LanguageCode } from '@repix/contracts';
import type { LanguageCode as LanguageCodeType } from '@repix/contracts';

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

/** Generate a 32-byte cryptographically random URL-safe token (`session` / `oauth state`). */
export function generateOpaqueToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/** Compute hex-encoded SHA-256 digest (64 chars) of an opaque token for DB storage. */
export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
}

/** Generate RFC 7636 PKCE `S256` code verifier and base64url SHA-256 challenge. */
export function generatePkcePair(): PkcePair {
  const codeVerifier = randomBytes(TOKEN_BYTES).toString('base64url');
  const codeChallenge = createHash('sha256').update(codeVerifier, 'utf8').digest('base64url');
  return { codeVerifier, codeChallenge };
}

export interface OAuthStateCookieInput {
  state: string;
  codeVerifier: string;
  preferredLanguage: LanguageCodeType;
  returnTo?: string | null;
  expiresAtMs: number;
}

export interface VerifiedOAuthState {
  codeVerifier: string;
  preferredLanguage: LanguageCodeType;
  returnTo: string | null;
}

/**
 * Validate a post-authentication `returnTo` path so only safe same-origin relative
 * paths are accepted (blocks `https://evil`, `//evil`, `/\evil`, and header injection).
 */
export function sanitizeRelativeReturnTo(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > 512 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('://') ||
    trimmed.includes('\r') ||
    trimmed.includes('\n')
  ) {
    return null;
  }
  return trimmed;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Sign an OAuth state + PKCE verifier payload with HMAC-SHA256 for storage in an `HttpOnly` cookie.
 * Stores only `stateHash` (not raw `state`) inside the cookie payload.
 */
export function signOAuthStateCookie(input: OAuthStateCookieInput, secret: string): string {
  const safeReturnTo = sanitizeRelativeReturnTo(input.returnTo);
  const body = Buffer.from(
    JSON.stringify({
      sh: hashOpaqueToken(input.state),
      cv: input.codeVerifier,
      lang: input.preferredLanguage,
      ...(safeReturnTo ? { rt: safeReturnTo } : {}),
      exp: input.expiresAtMs,
    }),
    'utf8',
  ).toString('base64url');

  const sig = createHmac('sha256', secret).update(body, 'utf8').digest('base64url');
  return `${body}.${sig}`;
}

/**
 * Verify an HMAC-signed OAuth state cookie against the callback `state` query parameter
 * in constant time and check expiration.
 */
export function verifyOAuthStateCookie(
  signedCookie: string,
  callbackState: string,
  secret: string,
  nowMs: number = Date.now(),
): VerifiedOAuthState | null {
  const dotIndex = signedCookie.indexOf('.');
  if (dotIndex <= 0 || dotIndex !== signedCookie.lastIndexOf('.')) {
    return null;
  }

  const body = signedCookie.slice(0, dotIndex);
  const providedSigPart = signedCookie.slice(dotIndex + 1);
  if (!body || !providedSigPart) {
    return null;
  }

  const expectedSig = createHmac('sha256', secret).update(body, 'utf8').digest();
  const providedSig = Buffer.from(providedSigPart, 'base64url');
  if (providedSig.length !== expectedSig.length || !timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!isObjectRecord(parsed)) {
    return null;
  }

  const stateHash = typeof parsed.sh === 'string' ? parsed.sh : '';
  const codeVerifier = typeof parsed.cv === 'string' ? parsed.cv : '';
  const lang = parsed.lang;
  const returnTo = sanitizeRelativeReturnTo(parsed.rt);
  const exp = typeof parsed.exp === 'number' ? parsed.exp : 0;

  if (!stateHash || !codeVerifier || !Number.isFinite(exp) || exp <= nowMs) {
    return null;
  }

  const callbackStateHash = Buffer.from(hashOpaqueToken(callbackState), 'utf8');
  const expectedStateHash = Buffer.from(stateHash, 'utf8');
  if (
    callbackStateHash.length !== expectedStateHash.length ||
    !timingSafeEqual(callbackStateHash, expectedStateHash)
  ) {
    return null;
  }

  const preferredLanguage: LanguageCodeType =
    lang === LanguageCode.English ? LanguageCode.English : LanguageCode.Arabic;

  return {
    codeVerifier,
    preferredLanguage,
    returnTo,
  };
}
