import { extractExternalErrorMessage, redactActionResponse } from './output-redactor.js';

describe('output-redactor', () => {
  it('fails closed and returns {} when outputAllowlist is empty', () => {
    const raw = { id: 1, name: 'Sara', national_id: '29901011234567', password_hash: 'secret' };
    expect(redactActionResponse(raw, [])).toEqual({});
  });

  it('extracts responseRootPath and strips all non-allowlisted fields across arrays and nested objects', () => {
    const raw = {
      Data: {
        Items: [
          {
            id: '402',
            name: 'شركة النور',
            branch: { name: 'Cairo', internalSecret: 'nope' },
            password_hash: 'bcrypt$xxx',
            national_id: '29801011234567',
          },
        ],
      },
    };

    const redacted = redactActionResponse(raw, ['id', 'name', 'branch.name'], '$.Data.Items');
    expect(redacted).toEqual([
      {
        id: '402',
        name: 'شركة النور',
        branch: { name: 'Cairo' },
      },
    ]);
    expect(JSON.stringify(redacted)).not.toContain('password_hash');
    expect(JSON.stringify(redacted)).not.toContain('national_id');
    expect(JSON.stringify(redacted)).not.toContain('internalSecret');
  });

  it('extracts custom, Laravel validation, and .NET/Spring RFC 7807 error messages cleanly', () => {
    expect(
      extractExternalErrorMessage({ meta: { err: 'Credit limit exceeded' } }, '$.meta.err'),
    ).toBe('Credit limit exceeded');
    expect(
      extractExternalErrorMessage({ errors: { discount_pct: ['Discount exceeds 10% limit'] } }),
    ).toBe('Discount exceeds 10% limit');
    expect(
      extractExternalErrorMessage({ title: 'Forbidden', detail: 'Branch access denied' }),
    ).toBe('Branch access denied');
  });
});
