import { ActionHttpMethod, ActionRiskTier } from '@repix/contracts';
import { describe, expect, it, vi } from 'vitest';
import {
  classifyNoisyEndpoint,
  isSensitiveHeaderName,
  parameterizeConcretePath,
} from './action-noise-filter.js';
import { parseCurlCommandToAction } from './curl-importer.js';
import { parseHarContentToActions } from './har-importer.js';
import { fetchSwaggerSpecFromUrl } from './swagger-url-fetcher.js';

describe('Smart Action Discovery Importers (041)', () => {
  it('parses Chrome DevTools cURL command, parameterizes IDs, infers JSON body schema, and strips auth headers', () => {
    const rawCurl = `curl --url 'https://crm.example.com/api/v1/customers/4921/orders?status=open&page=1' \\
      -X POST \\
      -H 'Authorization: Bearer super_secret_jwt_token_123' \\
      -H 'Cookie: session=abc999' \\
      -H 'Content-Type: application/json' \\
      --data-raw '{"vesselName":"MV Nile","amount":1250,"urgent":true}'`;

    const parsed = parseCurlCommandToAction(rawCurl);
    expect(parsed.sanitizedHeadersCount).toBe(2);
    expect(parsed.action.httpMethod).toBe(ActionHttpMethod.Post);
    expect(parsed.action.pathTemplate).toBe('/api/v1/customers/{customer_id}/orders');
    expect(parsed.action.riskTier).toBe(ActionRiskTier.Tier1WriteLow);
    expect(parsed.action.isEnabled).toBe(false);

    const serialized = JSON.stringify(parsed.action);
    expect(serialized).not.toContain('super_secret_jwt_token_123');
    expect(serialized).not.toContain('MV Nile');
    expect(serialized).not.toContain('abc999');

    expect(parsed.action.requestMappingJson).toEqual(
      expect.arrayContaining([
        { field: 'customer_id', location: 'path' },
        { field: 'status', location: 'query' },
        { field: 'page', location: 'query' },
        { field: 'vesselName', location: 'body' },
        { field: 'amount', location: 'body' },
        { field: 'urgent', location: 'body' },
      ]),
    );
  });

  it('parses Chrome HAR captures, skips static assets/OPTIONS, deduplicates parameterized routes, and counts stripped secrets', () => {
    const har = JSON.stringify({
      log: {
        version: '1.2',
        entries: [
          {
            request: {
              method: 'GET',
              url: 'https://crm.example.com/assets/app.bundle.js',
              headers: [],
            },
            response: { content: { mimeType: 'application/javascript' } },
          },
          {
            request: {
              method: 'OPTIONS',
              url: 'https://crm.example.com/api/clients/101',
              headers: [],
            },
            response: { content: { mimeType: 'text/plain' } },
          },
          {
            request: {
              method: 'GET',
              url: 'https://crm.example.com/api/clients/101?include=orders',
              headers: [{ name: 'Authorization', value: 'Bearer secret1' }],
              cookies: [{ name: 'sid', value: 'cookie1' }],
            },
            response: { content: { mimeType: 'application/json' } },
          },
          {
            request: {
              method: 'GET',
              url: 'https://crm.example.com/api/clients/202?fields=basic',
              headers: [{ name: 'X-Api-Key', value: 'secret2' }],
            },
            response: { content: { mimeType: 'application/json' } },
          },
        ],
      },
    });

    const parsed = parseHarContentToActions(har);
    expect(parsed.actions).toHaveLength(1);
    expect(parsed.sanitizedHeadersCount).toBe(3);
    expect(parsed.actions[0]?.pathTemplate).toBe('/api/clients/{client_id}');
    expect(parsed.actions[0]?.requestMappingJson).toEqual(
      expect.arrayContaining([
        { field: 'client_id', location: 'path' },
        { field: 'include', location: 'query' },
        { field: 'fields', location: 'query' },
      ]),
    );
  });

  it('classifies auth, health, and static paths as noisy and parameterizes UUIDs cleanly', () => {
    expect(classifyNoisyEndpoint(ActionHttpMethod.Post, '/api/auth/login').isNoisy).toBe(true);
    expect(classifyNoisyEndpoint(ActionHttpMethod.Get, '/api/v1/health/ready').isNoisy).toBe(true);
    expect(classifyNoisyEndpoint(ActionHttpMethod.Get, '/api/v1/invoices').isNoisy).toBe(false);
    expect(isSensitiveHeaderName('Authorization')).toBe(true);
    expect(isSensitiveHeaderName('Content-Type')).toBe(false);

    const parameterized = parameterizeConcretePath(
      '/api/invoices/550e8400-e29b-41d4-a716-446655440000/items/12',
    );
    expect(parameterized.pathTemplate).toBe('/api/invoices/{invoice_id}/items/{item_id}');
    expect(parameterized.pathParams).toEqual(['invoice_id', 'item_id']);
  });

  it('blocks private/metadata SSRF targets and probes /openapi.json with optional ephemeral authHeader', async () => {
    await expect(
      fetchSwaggerSpecFromUrl({
        specUrl: 'https://169.254.169.254/latest/meta-data',
        isProduction: true,
        allowLocalDevEgress: false,
      }),
    ).rejects.toThrow(/Blocked unsafe URL/);

    let capturedAuth: string | null = null;
    const mockFetch = vi.fn<typeof fetch>((url, init) => {
      const target = typeof url === 'string' ? url : url instanceof URL ? url.toString() : url.url;
      if (target === 'https://crm.example.com/') {
        return Promise.resolve(new Response('<html>Swagger UI</html>', { status: 200 }));
      }
      if (target === 'https://crm.example.com/openapi.json') {
        capturedAuth = new Headers(init?.headers).get('Authorization');
        return Promise.resolve(
          new Response(JSON.stringify({ openapi: '3.0.3', paths: {} }), { status: 200 }),
        );
      }
      return Promise.resolve(new Response('Not Found', { status: 404 }));
    });

    const fetched = await fetchSwaggerSpecFromUrl({
      specUrl: 'https://crm.example.com',
      authHeader: 'Bearer temp-token',
      isProduction: true,
      allowLocalDevEgress: false,
      dnsResolver: () => Promise.resolve(['93.184.216.34']),
      fetchImpl: mockFetch,
    });

    expect(capturedAuth).toBe('Bearer temp-token');
    expect(fetched.resolvedSpecUrl).toBe('https://crm.example.com/openapi.json');
    expect(fetched.specContent).toContain('"openapi":"3.0.3"');
  });
});
