import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalize(item));
  }
  const entries = Object.entries(value).toSorted(([a], [b]) => a.localeCompare(b));
  const out: Record<string, unknown> = {};
  for (const [key, prop] of entries) {
    if (prop !== undefined) {
      out[key] = canonicalize(prop);
    }
  }
  return out;
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

export function computePayloadHash(payload: unknown): string {
  return createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex');
}

export interface ConfirmationTokenClaims {
  tenantId: string;
  executionId: string;
  actorUserId: string;
  payloadHash: string;
  expiresAtMs: number;
}

export function signConfirmationToken(claims: ConfirmationTokenClaims, secret: string): string {
  const base = [
    claims.tenantId,
    claims.executionId,
    claims.actorUserId,
    claims.payloadHash,
    String(claims.expiresAtMs),
  ].join('.');
  const sig = createHmac('sha256', secret).update(base, 'utf8').digest('hex');
  return `cfm_v1.${claims.expiresAtMs}.${sig}`;
}

export function verifyConfirmationToken(
  token: string,
  expected: Omit<ConfirmationTokenClaims, 'expiresAtMs'>,
  secret: string,
  nowMs = Date.now(),
): { valid: boolean; reason?: 'malformed' | 'expired' | 'invalid_signature' } {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'cfm_v1') {
    return { valid: false, reason: 'malformed' };
  }
  const expiresAtMs = Number(parts[1]);
  if (!Number.isFinite(expiresAtMs)) {
    return { valid: false, reason: 'malformed' };
  }
  if (nowMs > expiresAtMs) {
    return { valid: false, reason: 'expired' };
  }

  const rebuilt = signConfirmationToken({ ...expected, expiresAtMs }, secret);
  const actualBuf = Buffer.from(token, 'utf8');
  const expectedBuf = Buffer.from(rebuilt, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
    return { valid: false, reason: 'invalid_signature' };
  }
  return { valid: true };
}
