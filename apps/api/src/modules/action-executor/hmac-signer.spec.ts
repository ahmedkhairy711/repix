import { buildActAsHeaders, signRepixRequest, verifyRepixSignature } from './hmac-signer.js';

describe('hmac-signer', () => {
  const secret = 'repix-signing-secret-test-key-32bytes';

  it('produces valid v1 HMAC-SHA256 signatures verified in constant time', () => {
    const now = 1_763_636_400;
    const sig = signRepixRequest({
      timestampSeconds: now,
      method: 'POST',
      path: '/api/repix/quotes?debug=1',
      actAsUserId: 'emp_482',
      rawBody: '{"customer_id":402,"discount_pct":8}',
      signingSecret: secret,
    });

    expect(sig.startsWith('v1=')).toBe(true);
    expect(
      verifyRepixSignature({
        timestampSeconds: now,
        method: 'POST',
        path: '/api/repix/quotes',
        actAsUserId: 'emp_482',
        rawBody: '{"customer_id":402,"discount_pct":8}',
        signingSecret: secret,
        signatureHeader: sig,
        nowSeconds: now + 60,
      }),
    ).toBe(true);
  });

  it('rejects tampered payloads, altered actAsUserId, or timestamps outside ±300s replay window', () => {
    const now = 1_763_636_400;
    const sig = signRepixRequest({
      timestampSeconds: now,
      method: 'POST',
      path: '/api/repix/quotes',
      actAsUserId: 'emp_482',
      rawBody: '{"discount_pct":8}',
      signingSecret: secret,
    });

    // 1-byte body tamper
    expect(
      verifyRepixSignature({
        timestampSeconds: now,
        method: 'POST',
        path: '/api/repix/quotes',
        actAsUserId: 'emp_482',
        rawBody: '{"discount_pct":9}',
        signingSecret: secret,
        signatureHeader: sig,
        nowSeconds: now,
      }),
    ).toBe(false);

    // Altered user
    expect(
      verifyRepixSignature({
        timestampSeconds: now,
        method: 'POST',
        path: '/api/repix/quotes',
        actAsUserId: 'emp_999',
        rawBody: '{"discount_pct":8}',
        signingSecret: secret,
        signatureHeader: sig,
        nowSeconds: now,
      }),
    ).toBe(false);

    // Stale replay (> 300s)
    expect(
      verifyRepixSignature({
        timestampSeconds: now,
        method: 'POST',
        path: '/api/repix/quotes',
        actAsUserId: 'emp_482',
        rawBody: '{"discount_pct":8}',
        signingSecret: secret,
        signatureHeader: sig,
        nowSeconds: now + 301,
      }),
    ).toBe(false);
  });

  it('builds complete Mode B Act-As header map including optional approver and idempotency key', () => {
    const headers = buildActAsHeaders({
      serviceApiKey: 'svc-key-1',
      signingSecret: secret,
      method: 'POST',
      path: '/api/repix/quotes',
      rawBody: '{}',
      actAsUserId: 'emp_482',
      actAsRoles: ['sales_agent'],
      approvedByUserId: 'mgr_12',
      idempotencyKey: 'exec_uuid_1',
      timestampSeconds: 1_763_636_400,
    });

    expect(headers.Authorization).toBe('Bearer svc-key-1');
    expect(headers['X-Repix-Act-As-User']).toBe('emp_482');
    expect(headers['X-Repix-Act-As-Roles']).toBe('sales_agent');
    expect(headers['X-Repix-Approved-By']).toBe('mgr_12');
    expect(headers['X-Repix-Idempotency-Key']).toBe('exec_uuid_1');
    expect(headers['X-Repix-Signature']?.startsWith('v1=')).toBe(true);
  });
});
