import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { validateEnv } from '../../config/env.validation.js';
import type { Env } from '../../config/env.validation.js';
import { LogOutboxMailSender } from './log-outbox-mail.sender.js';
import { resolveMailSender } from './mail.module.js';
import {
  escapeHtml,
  renderApprovalNotificationEmail,
  renderWorkspaceInvitationEmail,
  sanitizeHttpUrl,
} from './mail-templates.js';
import { ResendMailSender } from './resend-mail.sender.js';

function createConfig(overrides: Record<string, string> = {}): ConfigService<Env, true> {
  const env = validateEnv({
    NODE_ENV: 'development',
    RESEND_API_KEY: 're_test_super_secret_key',
    MAIL_FROM: 'Repix <no-reply@repix.ai>',
    RESEND_API_URL: 'https://api.resend.com/emails',
    ...overrides,
  });
  return new ConfigService<Env, true>(env);
}

describe('mail-templates', () => {
  it('escapes HTML special characters and rejects unsafe URL schemes', () => {
    expect(escapeHtml(`<script>"alert('x')" &</script>`)).toBe(
      '&lt;script&gt;&quot;alert(&#39;x&#39;)&quot; &amp;&lt;/script&gt;',
    );
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeHttpUrl('https://app.repix.ai/invite?token=abc')).toBe(
      'https://app.repix.ai/invite?token=abc',
    );
  });

  it('renders localized RTL Arabic and LTR English workspace invitations safely', () => {
    const ar = renderWorkspaceInvitationEmail({
      toEmail: 'agent@example.com',
      workspaceName: '<b>Nile Clinic</b>',
      invitedByName: 'Ahmed',
      role: 'admin',
      inviteUrl: 'https://app.repix.ai/invite?token=secret-token',
      rawToken: 'secret-token',
      expiresInDays: 7,
      preferredLanguage: 'ar',
    });
    expect(ar.html).toContain('dir="rtl"');
    expect(ar.html).toContain('&lt;b&gt;Nile Clinic&lt;/b&gt;');
    expect(ar.html).toContain('مشرف');
    expect(ar.text).toContain('https://app.repix.ai/invite?token=secret-token');

    const en = renderWorkspaceInvitationEmail({
      toEmail: 'agent@example.com',
      workspaceName: 'Nile Clinic',
      invitedByName: 'Ahmed',
      role: 'agent',
      inviteUrl: 'https://app.repix.ai/invite?token=secret-token',
      rawToken: 'secret-token',
      expiresInDays: 7,
      preferredLanguage: 'en',
    });
    expect(en.html).toContain('dir="ltr"');
    expect(en.html).toContain('Accept Invitation');
    expect(en.subject).toContain('Nile Clinic');
  });

  it('renders escaped Tier 2 approval alert emails', () => {
    const rendered = renderApprovalNotificationEmail({
      toEmail: 'owner@example.com',
      workspaceName: 'Amazon Marine',
      actionSlug: 'create_invoice',
      actionDisplayName: 'Create Invoice',
      requestedBy: 'Copilot <bot>',
      summaryText: 'Invoice #101 for $250',
      approvalUrl: 'https://app.repix.ai/app/approvals',
    });
    expect(rendered.subject).toContain('Create Invoice');
    expect(rendered.html).toContain('Copilot &lt;bot&gt;');
    expect(rendered.html).toContain('https://app.repix.ai/app/approvals');
    expect(rendered.text).toContain('create_invoice');
  });
});

describe('ResendMailSender', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('sends workspace invitation via Resend API without logging PII or secrets', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ id: 'email_123' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const sender = new ResendMailSender(createConfig());
    await sender.sendWorkspaceInvitationEmail({
      toEmail: 'invitee@example.com',
      workspaceName: 'Nile Clinic',
      invitedByName: 'Dr. Sara',
      role: 'agent',
      inviteUrl: 'https://app.repix.ai/invite?token=raw-secret-token-999',
      rawToken: 'raw-secret-token-999',
      expiresInDays: 7,
      preferredLanguage: 'en',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const firstCall = fetchMock.mock.calls[0];
    expect(firstCall).toBeDefined();
    if (!firstCall) {
      throw new Error('Expected fetch to be called');
    }
    const [url, init] = firstCall;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: 'Bearer re_test_super_secret_key',
      'Content-Type': 'application/json',
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(typeof init?.body).toBe('string');
    if (typeof init?.body !== 'string') {
      throw new Error('Expected JSON string body');
    }
    const parsedBody: unknown = JSON.parse(init.body);
    expect(parsedBody).toMatchObject({
      from: 'Repix <no-reply@repix.ai>',
      to: ['invitee@example.com'],
    });
    expect(init.body).toContain('raw-secret-token-999');

    const logged = logSpy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).not.toContain('raw-secret-token-999');
    expect(logged).not.toContain('invitee@example.com');
    expect(logged).not.toContain('re_test_super_secret_key');
  });

  it('sends approval notifications and throws redacted errors on non-2xx responses', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ message: 'Invalid' }), { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    const errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const sender = new ResendMailSender(createConfig());
    await expect(
      sender.sendApprovalNotificationEmail({
        toEmail: 'owner@example.com',
        workspaceName: 'Amazon Marine',
        actionSlug: 'refund_order',
        actionDisplayName: 'Refund Order',
        requestedBy: 'Copilot',
        summaryText: 'Refund order #42',
        approvalUrl: 'https://app.repix.ai/app/approvals',
      }),
    ).rejects.toThrow('status=422');

    const logged = errorSpy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('status=422');
    expect(logged).not.toContain('owner@example.com');
    expect(logged).not.toContain('re_test_super_secret_key');
  });
});

describe('resolveMailSender', () => {
  it('routes to LogOutboxMailSender in test or when RESEND_API_KEY is empty, and ResendMailSender otherwise', () => {
    const devWithKeyConfig = createConfig({
      NODE_ENV: 'development',
      RESEND_API_KEY: 're_live_123',
    });
    const testConfig = createConfig({ NODE_ENV: 'test', RESEND_API_KEY: 're_live_123' });
    const devEmptyConfig = createConfig({ NODE_ENV: 'development', RESEND_API_KEY: '' });

    const outbox = new LogOutboxMailSender(testConfig);
    const resend = new ResendMailSender(devWithKeyConfig);

    expect(resolveMailSender(testConfig, outbox, resend)).toBe(outbox);
    expect(resolveMailSender(devEmptyConfig, outbox, resend)).toBe(outbox);
    expect(resolveMailSender(devWithKeyConfig, outbox, resend)).toBe(resend);
  });
});
