import { describe, expect, it } from 'vitest';
import {
  buildSchemaAndMappingFromVisualParams,
  extractResponseFieldsFromSample,
  extractVisualParamsFromAction,
} from './action-schema-helpers';

describe('action-schema-helpers', () => {
  it('round-trips visual parameter rows to JSON Schema and requestMappingJson', () => {
    const built = buildSchemaAndMappingFromVisualParams([
      {
        id: '1',
        name: 'customer_id',
        type: 'string',
        location: 'path',
        required: true,
        description: 'CRM customer identifier',
      },
      {
        id: '2',
        name: 'limit',
        type: 'integer',
        location: 'query',
        required: false,
        description: 'Max rows',
      },
    ]);

    expect(built.inputSchemaJson).toEqual({
      type: 'object',
      properties: {
        customer_id: { type: 'string', description: 'CRM customer identifier' },
        limit: { type: 'integer', description: 'Max rows' },
      },
      required: ['customer_id'],
    });
    expect(built.requestMappingJson).toEqual([
      { field: 'customer_id', location: 'path' },
      { field: 'limit', location: 'query' },
    ]);

    const restored = extractVisualParamsFromAction(
      built.inputSchemaJson,
      built.requestMappingJson,
      '/api/customers/{customer_id}',
    );
    expect(restored).toHaveLength(2);
    expect(restored[0]?.name).toBe('customer_id');
    expect(restored[0]?.location).toBe('path');
    expect(restored[1]?.type).toBe('integer');
  });

  it('detects responseRootPath and flags sensitive fields like profit and password in sample CRM JSON', () => {
    const extracted = extractResponseFieldsFromSample(
      '{"data":[{"id":1,"name":"Ahmed","phone":"+20100","profit":9999,"passwordHash":"abc"}]}',
    );
    expect(extracted?.rootPath).toBe('data');
    expect(extracted?.fields).toEqual([
      { key: 'id', sensitive: false },
      { key: 'name', sensitive: false },
      { key: 'phone', sensitive: false },
      { key: 'profit', sensitive: true },
      { key: 'passwordHash', sensitive: true },
    ]);
  });
});
