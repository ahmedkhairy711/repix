import { describe, expect, it } from 'vitest';
import type { ExtensionPolicyConfig } from './matcher.js';
import {
  evaluateRecordingReadiness,
  extractHostFromTabUrl,
  validateSetupForm,
} from './validation.js';

const BASE_CONFIG: ExtensionPolicyConfig = {
  widgetBaseUrl: 'https://repix-web.vercel.app',
  apiBaseUrl: 'https://repix-api.onrender.com',
  systems: [
    {
      domain: 'crm.acme.com',
      publicKey: 'pk_live_acme123456',
      locale: 'ar',
      theme: 'auto',
    },
  ],
};

describe('validateSetupForm', () => {
  it('accepts valid setup values and normalizes full CRM URL to domain', () => {
    const result = validateSetupForm({
      widgetBaseUrl: 'https://repix-web.vercel.app/',
      apiBaseUrl: 'https://repix-api.onrender.com/',
      domain: 'https://crm.acme.com/dashboard/orders',
      publicKey: 'pk_live_abc123456',
      tokenStorageKey: 'auth_token',
    });

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.normalized).toEqual({
      widgetBaseUrl: 'https://repix-web.vercel.app',
      apiBaseUrl: 'https://repix-api.onrender.com',
      domain: 'crm.acme.com',
      publicKey: 'pk_live_abc123456',
      tokenStorageKey: 'auth_token',
    });
  });

  it('rejects empty domain and invalid publicKey format with per-field errors', () => {
    const result = validateSetupForm({
      widgetBaseUrl: 'https://repix-web.vercel.app',
      apiBaseUrl: 'https://repix-api.onrender.com',
      domain: '',
      publicKey: 'not-a-valid-key',
      tokenStorageKey: 'has space',
    });

    expect(result.ok).toBe(false);
    expect(result.errors.domain).toBeTruthy();
    expect(result.errors.publicKey).toBeTruthy();
    expect(result.errors.tokenStorageKey).toBeTruthy();
  });

  it('rejects linking Repix dashboard domain itself as the CRM domain', () => {
    const result = validateSetupForm({
      widgetBaseUrl: 'https://repix-web.vercel.app',
      apiBaseUrl: 'https://repix-api.onrender.com',
      domain: 'repix-web.vercel.app',
      publicKey: 'pk_live_abc123456',
      tokenStorageKey: '',
    });

    expect(result.ok).toBe(false);
    expect(result.errors.domain).toContain('Repix');
  });

  it('rejects non-HTTPS non-localhost service URLs', () => {
    const result = validateSetupForm({
      widgetBaseUrl: 'http://evil.example.com',
      apiBaseUrl: 'javascript:alert(1)',
      domain: 'crm.acme.com',
      publicKey: 'pk_stg_abc123456',
      tokenStorageKey: '',
    });

    expect(result.ok).toBe(false);
    expect(result.errors.widgetBaseUrl).toBeTruthy();
    expect(result.errors.apiBaseUrl).toBeTruthy();
  });
});

describe('evaluateRecordingReadiness', () => {
  it('blocks recording when no system is configured yet', () => {
    const result = evaluateRecordingReadiness({
      activeTabUrl: 'https://crm.acme.com/customers',
      config: null,
    });

    expect(result).toMatchObject({
      canRecord: false,
      reason: 'no_config',
      actionTarget: 'setup',
    });
  });

  it('blocks recording on internal chrome:// pages', () => {
    const result = evaluateRecordingReadiness({
      activeTabUrl: 'chrome://extensions/',
      config: BASE_CONFIG,
    });

    expect(result).toMatchObject({
      canRecord: false,
      reason: 'invalid_tab',
    });
  });

  it('blocks recording while viewing Repix dashboard itself', () => {
    const result = evaluateRecordingReadiness({
      activeTabUrl: 'https://repix-web.vercel.app/app/copilot',
      config: BASE_CONFIG,
    });

    expect(result).toMatchObject({
      canRecord: false,
      reason: 'repix_tab',
    });
  });

  it('blocks recording when active tab domain does not match configured CRM', () => {
    const result = evaluateRecordingReadiness({
      activeTabUrl: 'https://google.com/search?q=test',
      config: BASE_CONFIG,
    });

    expect(result).toMatchObject({
      canRecord: false,
      reason: 'domain_mismatch',
      actionTarget: 'setup',
    });
  });

  it('allows recording when active tab matches configured CRM domain', () => {
    const result = evaluateRecordingReadiness({
      activeTabUrl: 'https://crm.acme.com/orders/123',
      config: BASE_CONFIG,
    });

    expect(result).toEqual({ canRecord: true, targetHost: 'crm.acme.com' });
  });

  it('extracts host including port for localhost dev CRMs', () => {
    expect(extractHostFromTabUrl('http://localhost:5173/orders')).toBe('localhost:5173');
    expect(extractHostFromTabUrl('chrome://extensions')).toBeNull();
  });
});
