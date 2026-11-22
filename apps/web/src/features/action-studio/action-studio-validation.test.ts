import { ExecutionMode } from '@repix/contracts';
import { describe, expect, it } from 'vitest';
import {
  slugifyActionName,
  validateCreateActionForm,
  validateRegisterSystemForm,
} from './action-studio-validation';

describe('validateRegisterSystemForm', () => {
  it('accepts valid HTTPS and localhost system URLs', () => {
    expect(
      validateRegisterSystemForm(
        {
          name: 'Acme CRM',
          baseUrl: 'https://crm.acme.com',
          executionMode: ExecutionMode.BrowserProxy,
          identityEndpoint: '',
          handshakeEndpoint: '',
        },
        false,
      ),
    ).toEqual({ ok: true, errors: {} });

    expect(
      validateRegisterSystemForm(
        {
          name: 'Local Dev CRM',
          baseUrl: 'http://localhost:8000',
          executionMode: ExecutionMode.UserTokenPassthrough,
          identityEndpoint: '/api/me',
          handshakeEndpoint: '',
        },
        false,
      ),
    ).toEqual({ ok: true, errors: {} });
  });

  it('rejects empty name, bare https://, and malformed endpoints', () => {
    const res = validateRegisterSystemForm(
      {
        name: 'A',
        baseUrl: 'https://',
        executionMode: ExecutionMode.ServerActAs,
        identityEndpoint: '',
        handshakeEndpoint: 'api/no-leading-slash',
      },
      true,
    );

    expect(res.ok).toBe(false);
    expect(res.errors.name).toBeTruthy();
    expect(res.errors.baseUrl).toBeTruthy();
    expect(res.errors.handshakeEndpoint).toBeTruthy();
  });
});

describe('validateCreateActionForm & slugifyActionName', () => {
  it('validates snake_case slug, required titles, description, and path template', () => {
    const bad = validateCreateActionForm(
      {
        slug: 'Bad Slug!',
        displayNameAr: '',
        displayNameEn: 'A',
        description: 'short',
        pathTemplate: 'api/orders',
      },
      false,
    );

    expect(bad.ok).toBe(false);
    expect(bad.errors.slug).toBeTruthy();
    expect(bad.errors.displayNameAr).toBeTruthy();
    expect(bad.errors.displayNameEn).toBeTruthy();
    expect(bad.errors.description).toBeTruthy();
    expect(bad.errors.pathTemplate).toBeTruthy();

    const good = validateCreateActionForm(
      {
        slug: 'search_customers',
        displayNameAr: 'بحث عن عميل',
        displayNameEn: 'Search Customers',
        description: 'Searches CRM customers by phone or name',
        pathTemplate: '/api/customers/{id}',
      },
      false,
    );
    expect(good).toEqual({ ok: true, errors: {} });
  });

  it('slugifies English names into valid lowercase snake_case', () => {
    expect(slugifyActionName('Create New Invoice #1')).toBe('create_new_invoice_1');
    expect(slugifyActionName('123 Order')).toBe('act_123_order');
  });
});
