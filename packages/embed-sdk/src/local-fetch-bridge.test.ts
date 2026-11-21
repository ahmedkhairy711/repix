import { ActionHttpMethod, type CopilotLocalFetchEventPayload } from '@repix/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  assertSafeSameOriginPath,
  executeLocalFetch,
  redactLocalResponse,
} from './local-fetch-bridge.js';

function makeInstruction(
  overrides: Partial<CopilotLocalFetchEventPayload> = {},
): CopilotLocalFetchEventPayload {
  return {
    executionId: 'exec-1',
    idempotencyKey: 'idem-1',
    method: ActionHttpMethod.Get,
    path: '/api/customers',
    query: { q: 'ahmed' },
    headers: {},
    body: null,
    responseRootPath: 'data',
    outputAllowlist: ['id', 'name'],
    instructionSignature: 'sig-1',
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
    ...overrides,
  };
}

describe('local-fetch-bridge (018-embedded-copilot-widget)', () => {
  it('blocks absolute URLs, protocol-relative paths, and path traversals', () => {
    expect(() => assertSafeSameOriginPath('https://evil.example/steal')).toThrow(
      /Blocked unsafe local fetch path/,
    );
    expect(() => assertSafeSameOriginPath('//evil.example/steal')).toThrow(
      /Blocked unsafe local fetch path/,
    );
    expect(() => assertSafeSameOriginPath('/api/../admin/secrets')).toThrow(
      /Blocked unsafe local fetch path/,
    );
    expect(assertSafeSameOriginPath('/api/v1/customers')).toBe('/api/v1/customers');
  });

  it('redacts unapproved fields before data leaves the host browser', () => {
    const raw = {
      data: [
        { id: 10, name: 'Ahmed', password_hash: 'secret', national_id: '29901010101010' },
        { id: 11, name: 'Mona', password_hash: 'secret2' },
      ],
    };
    const redacted = redactLocalResponse(raw, 'data', ['id', 'name']);
    expect(redacted).toEqual([
      { id: 10, name: 'Ahmed' },
      { id: 11, name: 'Mona' },
    ]);
  });

  it('executes same-origin fetch with credentials and forwards Laravel CSRF meta header on writes', async () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'csrf-token');
    meta.setAttribute('content', 'laravel-csrf-xyz');
    document.head.append(meta);

    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ data: { id: 42, status: 'paid', internal_token: 'drop-me' } }),
        {
          status: 201,
          headers: { 'content-type': 'application/json' },
        },
      ),
    );

    const result = await executeLocalFetch(
      makeInstruction({
        method: ActionHttpMethod.Post,
        path: '/api/invoices',
        query: {},
        body: { customer_id: 10, amount: 500 },
        outputAllowlist: ['id', 'status'],
      }),
      mockFetch,
    );

    expect(result.ok).toBe(true);
    expect(result.httpStatus).toBe(201);
    expect(result.redactedData).toEqual({ id: 42, status: 'paid' });
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/invoices',
      expect.objectContaining({
        method: 'POST',
        credentials: 'same-origin',
        headers: expect.objectContaining({
          'X-CSRF-TOKEN': 'laravel-csrf-xyz',
          'X-Requested-With': 'XMLHttpRequest',
          'X-Repix-Idempotency-Key': 'idem-1',
        }),
      }),
    );

    meta.remove();
  });
});
