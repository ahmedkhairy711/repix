import { ActionHttpMethod, ExecutionMode } from '@repix/contracts';
import { BrowserProxyTransport, verifyLocalFetchInstruction } from './browser-proxy.transport.js';

describe('BrowserProxyTransport', () => {
  it('generates a signed same-origin local fetch instruction bound to path, payload, and outputAllowlist', () => {
    const transport = new BrowserProxyTransport();
    const secret = 'browser-proxy-signing-secret-1234';

    const result = transport.prepareLocalInstruction(
      {
        executionId: 'exec-bp-1',
        idempotencyKey: 'idem-bp-1',
        system: {
          id: 'sys-1',
          baseUrl: 'https://crm.acme.com',
          allowedDomains: ['crm.acme.com'],
          executionMode: ExecutionMode.BrowserProxy,
          identityEndpoint: null,
          serviceApiKey: null,
          signingSecret: secret,
        },
        action: {
          slug: 'search_customers',
          httpMethod: ActionHttpMethod.Get,
          pathTemplate: '/api/customers/{branch}',
          requestMapping: null,
          serverBoundParams: null,
          responseRootPath: '$.data',
          errorMessagePath: null,
          outputAllowlist: ['id', 'name'],
        },
        actor: { externalUserId: 'emp_1', roles: ['sales_agent'], permissions: [], attributes: {} },
        params: { branch: 'cairo', q: 'النور' },
      },
      secret,
    );

    if (result.kind !== 'local_fetch_required') {
      throw new Error('Expected local_fetch_required');
    }
    expect(result.instruction.path).toBe('/api/customers/cairo');
    expect(result.instruction.query).toEqual({ q: 'النور' });
    expect(result.instruction.outputAllowlist).toEqual(['id', 'name']);
    expect(verifyLocalFetchInstruction(result.instruction, secret)).toBe(true);

    // Tampering path invalidates signature
    expect(
      verifyLocalFetchInstruction({ ...result.instruction, path: '/api/admin/delete-all' }, secret),
    ).toBe(false);
  });
});
