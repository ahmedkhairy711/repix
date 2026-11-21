import { describe, expect, it } from 'vitest';
import { hostnameMatchesPattern, isAllowedServiceUrl, resolveInjectionForHost } from './matcher.js';

describe('Repix Chrome Extension matcher (024-copilot-enterprise-deployment)', () => {
  it('matches exact hostnames and wildcard subdomains safely', () => {
    expect(hostnameMatchesPattern('crm.company.com', 'crm.company.com')).toBe(true);
    expect(hostnameMatchesPattern('crm.company.com', 'https://crm.company.com/dashboard')).toBe(
      true,
    );
    expect(hostnameMatchesPattern('acme.odoo.com', '*.odoo.com')).toBe(true);
    expect(hostnameMatchesPattern('evil-odoo.com', '*.odoo.com')).toBe(false);
    expect(hostnameMatchesPattern('localhost', 'localhost')).toBe(true);
    expect(hostnameMatchesPattern('localhost:5173', 'localhost:5173')).toBe(true);
    expect(hostnameMatchesPattern('localhost:5174', 'localhost:5173')).toBe(false);
    expect(hostnameMatchesPattern('localhost:5173', 'http://localhost:5173')).toBe(true);
  });

  it('rejects insecure non-localhost HTTP service URLs', () => {
    expect(isAllowedServiceUrl('https://app.repix.ai')).toBe(true);
    expect(isAllowedServiceUrl('http://localhost:5174')).toBe(true);
    expect(isAllowedServiceUrl('http://insecure.example.com')).toBe(false);
    expect(isAllowedServiceUrl('javascript:alert(1)')).toBe(false);
  });

  it('gives IT-managed enterprise policy precedence over user sync storage', () => {
    const managed = {
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
      systems: [
        {
          domain: 'crm.company.com',
          publicKey: 'pk_live_enterprise_it',
          locale: 'ar',
          tokenStorageKey: 'auth_token',
        },
      ],
    };
    const sync = {
      widgetBaseUrl: 'https://app.repix.ai',
      apiBaseUrl: 'https://api.repix.ai',
      systems: [{ domain: 'crm.company.com', publicKey: 'pk_live_user_override' }],
    };

    const resolved = resolveInjectionForHost('crm.company.com', managed, sync);
    expect(resolved).toMatchObject({
      source: 'managed',
      binding: {
        publicKey: 'pk_live_enterprise_it',
        tokenStorageKey: 'auth_token',
      },
    });
    expect(resolveInjectionForHost('gmail.com', managed, sync)).toBeNull();
  });
});
