import { describe, expect, it } from 'vitest';
import {
  exportRecordedRequestsAsHar,
  mergeCapturedRequest,
  sanitizeCapturedRequest,
} from './recorder.js';

describe('Chrome Extension Action Recorder (042)', () => {
  it('sanitizes captured fetch/XHR calls by stripping all concrete PII values and ignoring static assets/Repix origin', () => {
    expect(
      sanitizeCapturedRequest({
        method: 'GET',
        url: 'https://crm.example.com/assets/main.js',
      }),
    ).toBeNull();

    expect(
      sanitizeCapturedRequest(
        {
          method: 'POST',
          url: 'https://repix-api.onrender.com/api/v1/copilot/runs/stream',
        },
        ['https://repix-api.onrender.com'],
      ),
    ).toBeNull();

    const captured = sanitizeCapturedRequest({
      method: 'POST',
      url: 'https://crm.example.com/api/v1/customers/4821/orders?branch=alex&page=1',
      bodyText: JSON.stringify({
        customerName: 'Ahmed Khairy',
        phone: '+201001234567',
        amount: 2500,
        urgent: true,
      }),
    });

    expect(captured).not.toBeNull();
    expect(captured?.pathTemplate).toBe('/api/v1/customers/{customer_id}/orders');
    expect(captured?.queryKeys).toEqual(['branch', 'page']);
    expect(captured?.bodyPlaceholder).toEqual({
      customerName: '',
      phone: '',
      amount: 0,
      urgent: false,
    });

    const serialized = JSON.stringify(captured);
    expect(serialized).not.toContain('Ahmed Khairy');
    expect(serialized).not.toContain('+201001234567');
    expect(serialized).not.toContain('2500');
  });

  it('deduplicates repeated endpoints across clicks and exports valid header-free HAR 1.2 JSON', () => {
    const first = sanitizeCapturedRequest({
      method: 'GET',
      url: 'https://crm.example.com/api/invoices/101?status=open',
    });
    const second = sanitizeCapturedRequest({
      method: 'GET',
      url: 'https://crm.example.com/api/invoices/202?customerId=99',
    });
    if (!first || !second) {
      throw new Error('Expected captures to be non-null');
    }

    const merged = mergeCapturedRequest(mergeCapturedRequest([], first), second);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.hitCount).toBe(2);
    expect(merged[0]?.queryKeys).toEqual(['status', 'customerId']);

    const harJson = exportRecordedRequestsAsHar(merged);
    const parsed: unknown = JSON.parse(harJson);
    expect(parsed).toMatchObject({
      log: {
        version: '1.2',
        entries: [
          {
            request: {
              method: 'GET',
              url: expect.stringContaining('/api/invoices/{invoice_id}'),
              headers: [],
              cookies: [],
            },
          },
        ],
      },
    });
  });
});
