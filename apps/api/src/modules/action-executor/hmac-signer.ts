import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { REPIX_HMAC_REPLAY_WINDOW_SECONDS } from '@repix/contracts';

export interface RepixSigningInput {
  timestampSeconds: number;
  method: string;
  path: string;
  actAsUserId: string;
  rawBody: string;
  signingSecret: string;
}

export function normalizeSigningPath(path: string): string {
  const withoutQuery = path.split('?')[0] ?? '/';
  return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
}

export function buildCanonicalSigningBase(input: Omit<RepixSigningInput, 'signingSecret'>): string {
  const bodyHash = createHash('sha256').update(input.rawBody, 'utf8').digest('hex');
  return [
    String(input.timestampSeconds),
    input.method.toUpperCase(),
    normalizeSigningPath(input.path),
    input.actAsUserId,
    bodyHash,
  ].join('.');
}

export function signRepixRequest(input: RepixSigningInput): string {
  const base = buildCanonicalSigningBase(input);
  const digest = createHmac('sha256', input.signingSecret).update(base, 'utf8').digest('hex');
  return `v1=${digest}`;
}

export interface VerifyRepixSignatureInput extends RepixSigningInput {
  signatureHeader: string;
  nowSeconds?: number;
  maxReplayWindowSeconds?: number;
}

export function verifyRepixSignature(input: VerifyRepixSignatureInput): boolean {
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxWindow = input.maxReplayWindowSeconds ?? REPIX_HMAC_REPLAY_WINDOW_SECONDS;

  if (Math.abs(nowSeconds - input.timestampSeconds) > maxWindow) {
    return false;
  }

  const expected = signRepixRequest(input);
  const actualBuf = Buffer.from(input.signatureHeader, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

export interface BuildActAsHeadersParams {
  serviceApiKey: string;
  signingSecret: string;
  method: string;
  path: string;
  rawBody: string;
  actAsUserId: string;
  actAsRoles?: readonly string[];
  approvedByUserId?: string | null;
  idempotencyKey: string;
  executionId?: string;
  timestampSeconds?: number;
}

export function buildActAsHeaders(params: BuildActAsHeadersParams): Record<string, string> {
  const timestampSeconds = params.timestampSeconds ?? Math.floor(Date.now() / 1000);
  const signature = signRepixRequest({
    timestampSeconds,
    method: params.method,
    path: params.path,
    actAsUserId: params.actAsUserId,
    rawBody: params.rawBody,
    signingSecret: params.signingSecret,
  });

  const headers: Record<string, string> = {
    Authorization: `Bearer ${params.serviceApiKey}`,
    'X-Repix-Act-As-User': params.actAsUserId,
    'X-Repix-Timestamp': String(timestampSeconds),
    'X-Repix-Idempotency-Key': params.idempotencyKey,
    'X-Repix-Signature': signature,
  };

  if (params.actAsRoles && params.actAsRoles.length > 0) {
    headers['X-Repix-Act-As-Roles'] = params.actAsRoles.join(',');
  }
  if (params.approvedByUserId) {
    headers['X-Repix-Approved-By'] = params.approvedByUserId;
  }
  if (params.executionId) {
    headers['X-Repix-Execution-Id'] = params.executionId;
  }
  return headers;
}
