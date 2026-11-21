import { ActionHttpMethod, ActionRiskTier } from '@repix/contracts';
import { OpenApiImportError, parseOpenApiSpecToActions } from './openapi-importer.js';

const SAMPLE_YAML = `
openapi: 3.0.3
info:
  title: Acme Laravel CRM
  version: 1.0.0
components:
  schemas:
    CreateQuoteInput:
      type: object
      required:
        - customer_id
        - product_id
      properties:
        customer_id:
          type: string
        product_id:
          type: string
        discount_pct:
          type: number
paths:
  /api/repix/customers:
    get:
      operationId: searchCustomers
      summary: Search customers
      parameters:
        - name: q
          in: query
          required: true
          schema:
            type: string
  /api/repix/quotes:
    post:
      operationId: createQuote
      summary: Create sales quote
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateQuoteInput'
  /api/repix/quotes/{id}:
    delete:
      operationId: deleteQuote
      summary: Delete quote
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
`;

describe('openapi-importer', () => {
  it('parses OpenAPI 3.0 YAML, resolves local $ref, assigns safe default tiers, and leaves ALL actions disabled', () => {
    const parsed = parseOpenApiSpecToActions(SAMPLE_YAML);
    expect(parsed).toHaveLength(3);
    expect(parsed.every((action) => !action.isEnabled)).toBe(true);

    const search = parsed.find((a) => a.slug === 'searchcustomers');
    const create = parsed.find((a) => a.slug === 'createquote');
    const remove = parsed.find((a) => a.slug === 'deletequote');

    expect(search?.httpMethod).toBe(ActionHttpMethod.Get);
    expect(search?.riskTier).toBe(ActionRiskTier.Tier0Read);
    expect(create?.httpMethod).toBe(ActionHttpMethod.Post);
    expect(create?.riskTier).toBe(ActionRiskTier.Tier1WriteLow);
    expect(create?.inputSchemaJson).toMatchObject({
      type: 'object',
      required: ['customer_id', 'product_id'],
    });
    expect(remove?.httpMethod).toBe(ActionHttpMethod.Delete);
    expect(remove?.riskTier).toBe(ActionRiskTier.Tier2WriteHigh);
  });

  it('rejects non-OpenAPI-3 documents and malformed specs cleanly', () => {
    expect(() => parseOpenApiSpecToActions('{"swagger":"2.0","paths":{}}')).toThrow(
      OpenApiImportError,
    );
    expect(() => parseOpenApiSpecToActions('')).toThrow(OpenApiImportError);
  });

  it('auto-detects and imports Postman Collection v2.1 JSON with nested folders, path params, query, and JSON bodies', () => {
    const postmanJson = JSON.stringify({
      info: {
        name: 'Client CRM API',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
      },
      item: [
        {
          name: 'Clients',
          item: [
            {
              name: 'List Clients',
              request: {
                method: 'GET',
                url: {
                  raw: '{{baseUrl}}/api/v1/clients?search=ahmed',
                  path: ['api', 'v1', 'clients'],
                  query: [{ key: 'search', value: 'ahmed', description: 'Client name' }],
                },
              },
            },
            {
              name: 'Add Client Note',
              request: {
                method: 'POST',
                url: '{{baseUrl}}/api/v1/clients/:client_id/notes',
                body: {
                  mode: 'raw',
                  raw: JSON.stringify({ content: 'Follow up', pinned: true, priority: 2 }),
                },
              },
            },
            {
              name: 'Delete Client',
              request: {
                method: 'DELETE',
                url: '{{baseUrl}}/api/v1/clients/{{id}}',
              },
            },
          ],
        },
      ],
    });

    const parsed = parseOpenApiSpecToActions(postmanJson);
    expect(parsed).toHaveLength(3);
    expect(parsed.every((a) => !a.isEnabled)).toBe(true);

    const list = parsed.find((a) => a.slug === 'list_clients');
    const addNote = parsed.find((a) => a.slug === 'add_client_note');
    const del = parsed.find((a) => a.slug === 'delete_client');

    expect(list?.riskTier).toBe(ActionRiskTier.Tier0Read);
    expect(list?.pathTemplate).toBe('/api/v1/clients');
    expect(list?.requestMappingJson).toContainEqual({ field: 'search', location: 'query' });

    expect(addNote?.riskTier).toBe(ActionRiskTier.Tier1WriteLow);
    expect(addNote?.pathTemplate).toBe('/api/v1/clients/{client_id}/notes');
    expect(addNote?.inputSchemaJson).toMatchObject({
      type: 'object',
      required: ['client_id'],
      properties: {
        client_id: { type: 'string' },
        content: { type: 'string' },
        pinned: { type: 'boolean' },
        priority: { type: 'integer' },
      },
    });

    expect(del?.riskTier).toBe(ActionRiskTier.Tier2WriteHigh);
    expect(del?.pathTemplate).toBe('/api/v1/clients/{id}');
  });
});
