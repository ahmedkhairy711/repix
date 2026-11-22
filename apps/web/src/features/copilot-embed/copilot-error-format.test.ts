import { describe, expect, it } from 'vitest';
import { CopilotHttpError, formatCopilotUserError } from './copilot-error-format';

describe('formatCopilotUserError', () => {
  it('turns HTTP 405/502/503 errors into friendly Arabic and English service messages', () => {
    const err = new CopilotHttpError(405, 'Copilot stream failed with HTTP 405');
    expect(formatCopilotUserError(err, 'ar')).toContain('غير متاحة مؤقتاً');
    expect(formatCopilotUserError(err, 'en')).toContain('temporarily unavailable');
    expect(formatCopilotUserError(err, 'ar')).not.toContain('405');
  });

  it('turns missing CRM session / 401 errors into friendly sign-in guidance', () => {
    const err = new CopilotHttpError(
      401,
      'User access token is required for user_token_passthrough systems',
      'UNAUTHENTICATED',
    );
    expect(formatCopilotUserError(err, 'ar')).toContain('تسجيل الدخول');
    expect(formatCopilotUserError(err, 'en')).toContain('sign in');
  });

  it('turns AI credential rejections into friendly AI config guidance', () => {
    const msg = formatCopilotUserError(
      { code: 'AI_AUTH_ERROR', message: 'AI provider rejected the configured credentials' },
      'ar',
    );
    expect(msg).toContain('إعدادات مساحة العمل');
    expect(msg).not.toContain('credentials');
  });

  it('turns network failures into friendly connectivity guidance', () => {
    expect(formatCopilotUserError(new TypeError('Failed to fetch'), 'ar')).toContain('الإنترنت');
    expect(formatCopilotUserError(new TypeError('Failed to fetch'), 'en')).toContain(
      'internet connection',
    );
  });

  it('preserves explicit policy denial reasons while hiding raw unknown errors', () => {
    expect(
      formatCopilotUserError(
        { code: 'POLICY_DENIED', message: 'Discounts above 10% require manager approval.' },
        'en',
      ),
    ).toBe('Discounts above 10% require manager approval.');

    expect(formatCopilotUserError(new Error('SQLSTATE 42P01 internal boom'), 'ar')).not.toContain(
      'SQLSTATE',
    );
  });
});
