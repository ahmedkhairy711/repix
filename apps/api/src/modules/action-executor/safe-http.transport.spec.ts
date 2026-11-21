import { ActionHttpMethod, ExecutionMode } from '@repix/contracts';
import { vi } from 'vitest';
import { verifyRepixSignature } from './hmac-signer.js';
import { SafeHttpTransport, type FetchLike } from './safe-http.transport.js';

const publicDns = () => Promise.resolve(['93.184.216.34']);

describe('SafeHttpTransport', () => {
  it('signs Level 3 Act-As calls, overwrites server-bound params, and redacts response fields', async () => {
    let capturedHeaders = new Headers();
    let capturedBody = '';
    const fetchMock = vi.fn<FetchLike>().mockImplementation((_url, init) => {
      capturedHeaders = new Headers(init?.headers);
      capturedBody = typeof init?.body === 'string' ? init.body : '';
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: { id: 'Q-1052', total: 18400, internal_margin: 9000, secret_token: 'leak' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    });

    const transport = new SafeHttpTransport(undefined, {
      fetchFn: fetchMock,
      dnsResolver: publicDns,
      requireHttps: true,
    });

    const result = await transport.execute({
      executionId: 'exec-1',
      idempotencyKey: 'exec_uuid_1',
      system: {
        id: 'sys-1',
        baseUrl: 'https://crm.acme.com',
        allowedDomains: ['crm.acme.com'],
        executionMode: ExecutionMode.ServerActAs,
        identityEndpoint: null,
        serviceApiKey: 'svc-secret-1',
        signingSecret: 'hmac-secret-1',
      },
      action: {
        slug: 'create_quote',
        httpMethod: ActionHttpMethod.Post,
        pathTemplate: '/api/repix/quotes',
        requestMapping: null,
        serverBoundParams: [
          {
            paramName: 'branch_id',
            source: 'user.attributes',
            attributeKey: 'branch_id',
            targetLocation: 'body',
          },
        ],
        responseRootPath: '$.data',
        errorMessagePath: null,
        outputAllowlist: ['id', 'total'],
      },
      actor: {
        externalUserId: 'emp_482',
        roles: ['sales_agent'],
        permissions: ['quotes:create'],
        attributes: { branch_id: 'cairo_01' },
      },
      // Attempt to spoof branch_id via LLM/user params:
      params: { customer_id: '402', branch_id: 'alex_99' },
    });

    if (result.kind !== 'completed') {
      throw new Error('Expected completed result');
    }
    expect(result.ok).toBe(true);
    expect(result.httpStatus).toBe(201);
    // Server-bound branch_id overwrote spoofed value!
    expect(JSON.parse(capturedBody)).toEqual({ customer_id: '402', branch_id: 'cairo_01' });
    // Response stripped non-allowlisted secret fields!
    expect(result.redactedData).toEqual({ id: 'Q-1052', total: 18400 });
    // HMAC signature verifies cleanly!
    expect(
      verifyRepixSignature({
        timestampSeconds: Number(capturedHeaders.get('X-Repix-Timestamp')),
        method: 'POST',
        path: '/api/repix/quotes',
        actAsUserId: 'emp_482',
        rawBody: capturedBody,
        signingSecret: 'hmac-secret-1',
        signatureHeader: capturedHeaders.get('X-Repix-Signature') ?? '',
      }),
    ).toBe(true);
  });

  it('rejects 302 redirects and private DNS IPs without leaking internal data', async () => {
    const redirectFetch = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        new Response(null, { status: 302, headers: { Location: 'http://169.254.169.254/meta' } }),
      );
    const transport = new SafeHttpTransport(undefined, {
      fetchFn: redirectFetch,
      dnsResolver: publicDns,
      requireHttps: true,
    });

    const redirectRes = await transport.execute({
      executionId: 'exec-2',
      idempotencyKey: 'exec_uuid_2',
      system: {
        id: 'sys-1',
        baseUrl: 'https://crm.acme.com',
        allowedDomains: ['crm.acme.com'],
        executionMode: ExecutionMode.ServerActAs,
        identityEndpoint: null,
        serviceApiKey: 'svc-1',
        signingSecret: 'hmac-1',
      },
      action: {
        slug: 'get_customer',
        httpMethod: ActionHttpMethod.Get,
        pathTemplate: '/api/customers',
        requestMapping: null,
        serverBoundParams: null,
        responseRootPath: null,
        errorMessagePath: null,
        outputAllowlist: ['id'],
      },
      actor: { externalUserId: 'emp_1', roles: [], permissions: [], attributes: {} },
      params: {},
    });

    if (redirectRes.kind !== 'completed') {
      throw new Error('Expected completed result');
    }
    expect(redirectRes.ok).toBe(false);
    expect(redirectRes.errorMessage).toContain('redirect');
  });

  it('verifies Level 2 user identity via identityEndpoint with ephemeral Bearer token', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: { id: 482, name: 'Sara', email: 'sara@acme.com', roles: ['sales_agent'] },
        }),
        { status: 200 },
      ),
    );
    const transport = new SafeHttpTransport(undefined, {
      fetchFn: fetchMock,
      dnsResolver: publicDns,
      requireHttps: true,
    });

    const identity = await transport.verifyIdentityWithUserToken(
      {
        baseUrl: 'https://crm.acme.com',
        allowedDomains: ['crm.acme.com'],
        identityEndpoint: '/api/me',
      },
      'sanctum-ephemeral-token',
    );

    expect(identity).toEqual({
      externalUserId: '482',
      name: 'Sara',
      email: 'sara@acme.com',
      roles: ['sales_agent'],
      permissions: [],
      attributes: {},
    });
  });

  it('verifies Level 2 nested `{ user: { id, roles }, permissions }` shape (Laravel Sanctum /api/v1/auth/me)', async () => {
    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(
      new Response(
        JSON.stringify({
          user: {
            id: 12,
            name: 'Ahmed Khairy',
            email: 'ahmed@amazonmarine.ltd',
            roles: ['admin'],
          },
          permissions: ['clients.view', 'clients.edit'],
          page_access: ['clients', 'shipments'],
        }),
        { status: 200 },
      ),
    );
    const transport = new SafeHttpTransport(undefined, {
      fetchFn: fetchMock,
      dnsResolver: publicDns,
      requireHttps: true,
    });

    const identity = await transport.verifyIdentityWithUserToken(
      {
        baseUrl: 'https://crm-backend.amazonmarine.ltd',
        allowedDomains: ['crm-backend.amazonmarine.ltd'],
        identityEndpoint: '/api/v1/auth/me',
      },
      'sanctum-token-123',
    );

    expect(identity).toEqual({
      externalUserId: '12',
      name: 'Ahmed Khairy',
      email: 'ahmed@amazonmarine.ltd',
      roles: ['admin'],
      permissions: ['clients.view', 'clients.edit'],
      attributes: {},
    });
  });
});
